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
const { execFile } = require('child_process');

const CONFIG_PATH = process.env.MODEL_ROUTER_CONFIG || path.join(
  process.env.HOME || process.env.USERPROFILE,
  '.config', 'model-router', 'config.json');
const USAGE_LOG = path.join(path.dirname(CONFIG_PATH), 'usage.jsonl');

const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
const cooldowns = new Map(); // "baseURL::model" -> 冷却到期时间戳

const ckey = (group, c) => `${group}::${c.baseURL}::${c.model}`;
const inCooldown = (group, c) => {
  const exp = cooldowns.get(ckey(group, c));
  return exp !== undefined && Date.now() < exp;
};
const cool = (group, c, sec) => cooldowns.set(ckey(group, c), Date.now() + sec * 1000);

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
  if (c.transport === 'opencode') return await attemptViaOpenCode(c, body, timeoutMs);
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


async function downloadTo(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('download ' + res.status);
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

async function attemptViaOpenCode(c, body, timeoutMs) {
  // Zen 等模型走 OpenCode 自己的端点：通过 opencode run 调用
  const lines = [];
  const imageFiles = [];
  let imgIdx = 0;
  const tmpDir = '/tmp/model-router-img-' + process.pid;
  try { fs.mkdirSync(tmpDir, { recursive: true }); } catch {}

  for (const m of body.messages || []) {
    let text = '';
    let imgs = [];
    if (typeof m.content === 'string') {
      text = m.content;
    } else if (Array.isArray(m.content)) {
      text = m.content.filter((p) => p.type === 'text').map((p) => p.text || '').join('\n');
      for (const p of m.content) {
        const src = p && (p.image_url ? p.image_url.url : (p.type === 'input_image' ? (p.image_url || {}).url : null));
        if (src) imgs.push(src);
      }
    }
    if (!text && !imgs.length) continue;
    const who = m.role === 'system' ? '系统指令：' : m.role === 'user' ? '用户：' : '助手：';
    let line = who + text;
    for (const src of imgs) {
      imgIdx++;
      const ext = /\.(png|jpe?g|gif|webp)/i.exec(src.split('?')[0])?.[1] || 'png';
      const file = path.join(tmpDir, `img${imgIdx}.${ext}`);
      if (src.startsWith('file://')) {
        // local file: OpenCode attachments use file: URLs; Node fetch can't read them
        const localPath = require('url').fileURLToPath(src);
        try {
          fs.copyFileSync(localPath, file);
        } catch (e) { console.error(`[router] copy FAILED ${localPath}: ${e.message}`); continue; }
      } else if (src.startsWith('data:')) {
        fs.writeFileSync(file, Buffer.from(src.split(',')[1], 'base64'));
      } else {
        try { await downloadTo(src, file); } catch { continue; }
      }
      imageFiles.push(file);
      line += `\n[附图 ${imgIdx}: ${file}]`;
    }
    lines.push(line);
  }
  const prompt = lines.join('\n\n');
  console.error(`[router] opencode transport: ${imageFiles.length} image(s) attached to ${c.model}`);
  const args = ['run', '--model', c.model, '--format', 'json', '--archived'];
  for (const f of imageFiles) args.push('--file', f);
  args.push(prompt);

  const text = await new Promise((resolve, reject) => {
    let out = '', err = '';
    const child = execFile('opencode', args, { timeout: timeoutMs, maxBuffer: 20 * 1024 * 1024 }, (e, stdout, stderr) => {
      if (e && !stdout) return reject(Object.assign(new Error(String(stderr || e.message).slice(0, 300)), { handled: false, quota: /quota|limit|429|rate/i.test(String(stderr || e.message)) }));
      const parts = [];
      for (const ln of stdout.split('\n')) {
        try { const j = JSON.parse(ln); if (j.type === 'text' && j.part && j.part.text) parts.push(j.part.text); } catch {}
      }
      if (!parts.length) return reject(Object.assign(new Error('empty response from ' + c.model), { handled: true, quota: false }));
      resolve(parts.join('\n'));
    });
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
  });
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  const fake = {
    ok: true,
    json: async () => ({
      id: 'chatcmpl-router-opencode-' + Date.now(),
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: c.model,
      choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    }),
  };
  return fake;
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

  let pool = group.candidates.filter((c) => !inCooldown(body.model, c) && !c.skip);
  if (img) {
    pool = pool.filter((c) => c.vision);
  } else {
    const textPool = pool.filter((c) => !c.vision);
    if (textPool.length) pool = textPool;
  }
  if (!pool.length) pool = group.candidates.filter((c) => !inCooldown(body.model, c) && !c.skip);

  let lastErr = null;
  if (!pool.length) {
    console.error(`[router] EMPTY POOL for ${body.model}: candidates=${group.candidates.length}, cooled=${group.candidates.filter((c) => inCooldown(body.model, c)).map((c) => c.model).join(',')}`);
  }
  for (const c of pool) {
    let up = null;
    try {
      up = await attempt(c, body, timeoutMs);
    } catch (e) {
      lastErr = e;
      console.error(`[router] candidate ${c.model} failed: ${e.status || ''} ${e.message} (quota=${!!e.quota}, handled=${!!e.handled})`);
      if (e.quota) cool(body.model, c, cfg.cooldownSeconds || 600);
      else if (!e.handled) cool(body.model, c, 60);
      continue; // 换下一个候选
    }
    logUsage({
      logical: body.model,
      served: c.model,
      tier: c.tier,
      vision: img,
      ok: true,
    });
    if (isStream && c.transport === 'opencode') {
      // opencode 传输无法真正流式：缓冲后按增量分块发出（必须用 delta 格式，
      // 否则 OpenCode 的流式解析器会丢弃全部内容）
      const data = await up.json();
      const text = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
      const id = data.id || ('chatcmpl-router-opencode-' + Date.now());
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(`data: ${JSON.stringify({ id, object: 'chat.completion.chunk', created: data.created, model: c.model, choices: [{ index: 0, delta: { role: 'assistant', content: text }, finish_reason: null }] })}\n\n`);
      res.write(`data: ${JSON.stringify({ id, object: 'chat.completion.chunk', created: data.created, model: c.model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: data.usage })}\n\n`);
      res.write('data: [DONE]\n\n');
      return res.end();
    }
    if (isStream) return serveStream(res, up);
    const data = await up.json();
    const msg = data && data.choices && data.choices[0] && data.choices[0].message;
    const hasToolCalls = msg && msg.tool_calls && msg.tool_calls.length > 0;
    if (!msg || ((!msg.content || !String(msg.content).trim()) && !hasToolCalls)) {
      // 空内容响应 = 失败，冷却并换下一个候选（OpenCode 收到空消息会卡住）
      lastErr = new Error('empty response from ' + c.model);
      console.error(`[router] ${c.model} returned empty content; falling back`);
      cool(body.model, c, 60);
      continue;
    }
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
      // 内部调试：强制冷却某逻辑模型组的第 N 个候选，用于验证降级
      const parts = url.pathname.split('/');
      const groupName = parts[2];
      const idx = parseInt(parts[3] || '0', 10);
      const group = cfg.models[groupName];
      if (!group || !group.candidates[idx]) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: { message: `unknown group/candidate: ${groupName}/${idx}` } }));
      }
      cool(groupName, group.candidates[idx], 3600);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ cooled: idx, group: groupName, model: group.candidates[idx].model }));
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