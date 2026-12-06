#!/usr/bin/env node
'use strict';
/*
 * model-router — 本地 OpenAI 兼容模型路由
 *
 * 策略（配置在 ~/.config/model-router/config.json）：
 *   - 每个逻辑模型（如 smart / smart-vision）对应一组有序列候选
 *   - 免费优先；遇到 429/402/5xx/额度耗尽 → 冷却该候选并自动切换下一个
 *   - 请求带图片时自动只选视觉候选，纯文本优先非视觉候选（省视觉额度）
 *   - 容量感知（contextWindow 声明在候选上）：
 *       每请求现场估算上下文 token（经验系数 + 真实 usage 校准），
 *       免费小窗口候选优先；装不下自动升级到最小够用候选；
 *       粘性滞回：升过的模型保持，直到上下文压到其窗口一半以下才允许降回。
 *   - 容量类 400（prompt too long）不冷却，继续尝试更大的候选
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

// ---- 上下文容量感知选择 ----
const TOKEN_RATES = new Map(); // group -> chars/token（按真实 usage 校准）
const STICKY = new Map();      // group -> { key, window } 粘性滞回状态
const CTX_MARGIN = 256;        // 窗口安全余量（token）
const IMG_TOKEN_EST = 1500;    // 单图粗略 token 数
const DEFAULT_OUT_RESERVE = 4096; // 未声明 max_tokens 时的输出预留

function promptEstimate(group, body) {
  let chars = 0, imgs = 0;
  for (const m of body.messages || []) {
    if (typeof m.content === 'string') {
      chars += m.content.length;
    } else if (Array.isArray(m.content)) {
      for (const p of m.content) {
        if (typeof p.text === 'string') chars += p.text.length;
        else if (p.image_url || p.type === 'input_image' || (p.image_url && p.image_url.url)) imgs++;
      }
    }
  }
  const rate = TOKEN_RATES.get(group) || 2.0; // 起步保守中英混合估算
  return { tokens: Math.ceil((chars + imgs * IMG_TOKEN_EST) / rate), chars, imgs, rate };
}

const fitsWindow = (c, need) => need <= effWindow(c) - CTX_MARGIN;

// opencode 传输把 prompt 当命令行参数传，单参数上限 ~128KB（约 5 万 token），按此封顶
const effWindow = (c) => {
  const w = c.contextWindow || Infinity;
  return c.transport === 'opencode' ? Math.min(w, 50000) : w;
};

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
    // 上下文超限：候选装不下，不是可靠性问题 → 不冷却，继续尝试更大窗口候选
    err.capacity = /context (length|window|exceed)|too long|input too long|too many tokens|maximum context|prompt length|超过.*上下文/i.test(text);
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
      if (e && !stdout) return reject(Object.assign(new Error(String(stderr || e.message).slice(0, 300)), { handled: /E2BIG|argument list too long|ENOBUFS/i.test(String(stderr || e.message)), quota: /quota|limit|429|rate/i.test(String(stderr || e.message)) }));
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

  // 容量感知选择：估算本请求上下文，按 免费→付费、窗口小→大 排序选候选
  const est = promptEstimate(body.model, body);
  const need = est.tokens + (body.max_tokens || DEFAULT_OUT_RESERVE);
  const idxOf = new Map(group.candidates.map((c, i) => [ckey(body.model, c), i]));
  const byWindow = (a, b) => (effWindow(a) - effWindow(b))
    || (idxOf.get(ckey(body.model, a)) - idxOf.get(ckey(body.model, b)));

  let order = null;
  let sticky = false;
  const st = STICKY.get(body.model);
  if (st) {
    const active = group.candidates[idxOf.get(st.key)];
    if (active && pool.includes(active) && fitsWindow(active, need)) {
      if (est.tokens * 2 >= st.window) {
        order = [active, ...pool.filter((c) => c !== active)]; // 粘性：保持当前模型
        sticky = true;
      } else {
        STICKY.delete(body.model); // 上下文压到一半以下 → 允许降回小窗口
      }
    } else {
      STICKY.delete(body.model); // 当前候选冷却了或装不下 → 重新选择（升级）
    }
  }
  if (!order) {
    const fitting = pool.filter((c) => fitsWindow(c, need));
    const freeFit = fitting.filter((c) => c.tier !== 'paid').sort(byWindow); // 免费小窗口优先
    const paidFit = fitting.filter((c) => c.tier === 'paid');
    const overflow = pool.filter((c) => !fitsWindow(c, need)).sort(byWindow); // 估算误差的兜底
    order = [...freeFit, ...paidFit, ...overflow];
  }

  let lastErr = null;
  if (!pool.length) {
    console.error(`[router] EMPTY POOL for ${body.model}: candidates=${group.candidates.length}, cooled=${group.candidates.filter((c) => inCooldown(body.model, c)).map((c) => c.model).join(',')}`);
  }
  for (const c of order) {
    let up = null;
    try {
      up = await attempt(c, body, timeoutMs);
    } catch (e) {
      lastErr = e;
      console.error(`[router] candidate ${c.model} failed: ${e.status || ''} ${e.message} (quota=${!!e.quota}, handled=${!!e.handled})`);
      if (e.quota) cool(body.model, c, cfg.cooldownSeconds || 600);
      else if (!e.capacity && !e.handled) cool(body.model, c, 60);
      continue; // 换下一个候选
    }
    logUsage({
      logical: body.model,
      served: c.model,
      tier: c.tier,
      vision: img,
      ok: true,
    });
    STICKY.set(body.model, { key: ckey(body.model, c), window: c.contextWindow || Infinity });
    console.error(`[router] capacity ${body.model}: prompt≈${est.tokens} tok (chars=${est.chars}, imgs=${est.imgs}, rate=${est.rate.toFixed(2)}) → ${c.model}${c.contextWindow ? ` (window ${c.contextWindow})` : ''} [${sticky ? 'sticky' : 'selected'}]`);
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
    // 用真实 prompt_tokens 校准字符/token 估算系数（HTTP 候选才有真实 usage）
    const real = data && data.usage && data.usage.prompt_tokens;
    if (real > 0 && est.chars > 0) {
      const obs = est.chars / real;
      const old = TOKEN_RATES.get(body.model) || 2.0;
      TOKEN_RATES.set(body.model, Math.min(8, Math.max(1, old * 0.6 + obs * 0.4)));
    }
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
        // 上报候选池最大窗口：客户端据此决定何时压缩（容量感知升级由路由兜底）
        limit: {
          context: Math.max(131072, ...g.candidates.map((c) => c.contextWindow || 0)),
          output: 16384,
        },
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