#!/usr/bin/env node
'use strict';
/*
 * model-router — 本地 OpenAI 兼容模型路由
 *
 * 策略（配置在 ~/.config/model-router/config.json）：
 *   - 每个逻辑模型（如 smart / smart-vision）对应一组有序列候选
 *   - 免费优先；遇到 429/402/5xx/额度耗尽 → 冷却该候选并自动切换下一个
 *   - 请求带图片时自动只选视觉候选，纯文本优先非视觉候选（省视觉额度）
 *   - 全部失败才向 OpenCode 返回错误
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');

const CONFIG_PATH = process.env.MODEL_ROUTER_CONFIG || path.join(
  process.env.HOME || process.env.USERPROFILE,
  '.config', 'model-router', 'config.json');
const USAGE_LOG = path.join(path.dirname(CONFIG_PATH), 'usage.jsonl');

const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
const cooldowns = new Map(); // "baseURL::model" -> 冷却到期时间戳

const ckey = (c) => `${c.baseURL}::${c.model}`;
const inCooldown = (c) => {
  const exp = cooldowns.get(ckey(c));
  return exp !== undefined && Date.now() < exp;
};
const cool = (c, sec) => cooldowns.set(ckey(c), Date.now() + sec * 1000);

function logUsage(entry) {
  try {
    fs.appendFileSync(USAGE_LOG, JSON.stringify({ t: new Date().toISOString(), ...entry }) + '\n');
  } catch { /* 日志失败不影响服务 */ }
}

function hasImage(body) {
  if (!body || !Array.isArray(body.messages)) return false;
  return body.messages.some((m) => {
    if (typeof m.content === 'string') return false;
    return Array.isArray(m.content) && m.content.some(
      (p) => p && (p.type === 'image_url' || p.type === 'input_image' || p.image_url));
  });
}

async function attempt(c, body, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(c.baseURL + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${c.apiKey}`,
      },
      body: JSON.stringify({ ...body, model: c.model }),
      signal: ctrl.signal,
    });
    if (res.ok) return res;
    const text = await res.text().catch(() => '');
    const err = new Error(`upstream ${res.status}: ${text.slice(0, 200)}`);
    err.status = res.status;
    // 额度/限流类错误 → 值得冷却；鉴权类 → 立即切换但不冷却
    err.quota = /quota|balance|insufficient|余额|额度|credit|too many|rate.?limit/i.test(text)
      || res.status === 429 || res.status === 402;
    err.handled = res.status === 401 || res.status === 403;
    throw err;
  } catch (e) {
    if (e.name === 'AbortError') {
      const err = new Error('upstream timeout');
      err.quota = false;
      err.handled = false;
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

function serveStream(res, upstream) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  Readable.fromWeb(upstream.body).pipe(res);
}


async function handleChat(req, res, body) {
  const group = cfg.models[body.model];
  if (!group) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: { message: `unknown model: ${body.model}`, type: 'invalid_request_error' } }));
  }
  const img = hasImage(body);
  const isStream = body.stream === true;
  const timeoutMs = cfg.requestTimeoutMs || (isStream ? 300000 : 120000);

  let pool = group.candidates.filter((c) => !inCooldown(c) && !c.skip);
  if (img) {
    pool = pool.filter((c) => c.vision);
  } else {
    const textPool = pool.filter((c) => !c.vision);
    if (textPool.length) pool = textPool;
  }
  if (!pool.length) pool = group.candidates.filter((c) => !inCooldown(c) && !c.skip);

  let lastErr = null;
  for (const c of pool) {
    let up = null;
    try {
      up = await attempt(c, body, timeoutMs);
    } catch (e) {
      lastErr = e;
      if (e.quota) cool(c, cfg.cooldownSeconds || 600);
      else if (!e.handled) cool(c, 60);
      continue; // 换下一个候选
    }
    logUsage({
      logical: body.model,
      served: c.model,
      tier: c.tier,
      vision: img,
      ok: true,
    });
    if (isStream) return serveStream(res, up);
    const data = await up.json();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(data));
  }
  logUsage({ logical: body.model, served: null, tier: null, vision: img, ok: false });
  const status = lastErr && (lastErr.status >= 400 && lastErr.status < 500) ? lastErr.status : 502;
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: { message: `all candidates failed: ${lastErr ? lastErr.message : 'unknown'}`, type: 'router_error' } }));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'GET' && url.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ status: 'ok', models: Object.keys(cfg.models) }));
    }
    if (req.method === 'GET' && url.pathname === '/v1/models') {
      const data = Object.entries(cfg.models).map(([id, g]) => ({
        id,
        object: 'model',
        created: 0,
        owned_by: 'model-router',
        description: g.description || '',
      }));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ object: 'list', data }));
    }
    if (req.method === 'GET' && url.pathname.startsWith('/__cooldown/')) {
      // 内部调试：强制冷却第 N 个候选，用于验证降级
      const idx = parseInt(url.pathname.split('/')[2], 10);
      for (const g of Object.values(cfg.models)) {
        if (g.candidates[idx]) cool(g.candidates[idx], 3600);
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ cooled: idx }));
    }
    if (req.method === 'POST' && url.pathname === '/v1/chat/completions') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      return await handleChat(req, res, body);
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'not found' } }));
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: String(e) } }));
  }
});

const listenAddr = cfg.listen || '127.0.0.1:8787';
const [listenHost, listenPort] = listenAddr.split(':');
server.listen(Number(listenPort), listenHost, () => {
  console.log(`model-router listening on ${listenHost}:${listenPort}`);
  console.log(`logical models: ${Object.keys(cfg.models).join(', ')}`);
});