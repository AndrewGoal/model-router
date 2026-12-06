# model-router

本地 OpenAI 兼容**模型路由**：给 OpenCode 等客户端一个统一入口，**免费模型优先，额度耗尽自动降级付费**，请求带图自动分流到视觉模型。零依赖（单个 Node 脚本），支持 Linux / macOS / Windows。

## 解决什么问题

- 免费模型（OpenRouter `:free`、各平台免费额度）会限流、用完就 429，你不想守着终端手动切模型
- 有些模型只支持文本、有些支持图像，希望同一入口智能分流
- 不想引入 LiteLLM / one-api 这类重量级方案

## 工作方式

```
Client (OpenCode 等)
   │  POST /v1/chat/completions   model: "smart"
   ▼
model-router (127.0.0.1:8790)
   ├─ 请求带图片？ → 只从 vision 候选里选
   ├─ 免费候选 → 成功则返回
   ├─ 容量感知 → 免费小窗口候选优先；上下文装不下自动升级到最小够用候选
   ├─ 429/402/quota → 冷却该候选(默认10分钟) → 自动尝试付费候选
   └─ 全部失败 → 返回错误
```

策略就是配置文件里的一张候选表，按顺序尝试，错了自动换。客户端无感。

## 快速开始

需要 Node.js 18+（用内置 fetch，零 npm 依赖）。

```bash
git clone <repo> model-router
cd model-router
./install.sh          # Linux 用 systemd，macOS 用 launchd，Windows 复制文件
```

然后编辑 `~/.config/model-router/config.json` 填入 API 密钥，重启服务：

```bash
systemctl --user restart model-router   # Linux
launchctl kickstart -k gui/$(id -u)/ai.model-router  # macOS
```

验证：

```bash
curl -s http://127.0.0.1:8790/health
curl -s http://127.0.0.1:8790/v1/chat/completions \
  -H 'Content-Type: application/json' \
  -d '{"model":"smart","messages":[{"role":"user","content":"你好"}]}'
```

## 配置

`~/.config/model-router/config.json`（参考 [`config.example.json`](config.example.json)）：

```jsonc
{
  "listen": "127.0.0.1:8790",   // 只监听本机
  "cooldownSeconds": 600,        // 额度耗尽后候选的冷却时间
  "models": {
    "smart": {                   // 逻辑模型名，客户端这样引用
      "candidates": [            // 按优先级排列
        { "baseURL": "https://openrouter.ai/api/v1", "apiKey": "sk-...",
          "model": "某免费模型:free", "vision": false, "tier": "free" },
        { "baseURL": "https://api.siliconflow.cn/v1", "apiKey": "sk-...",
          "model": "付费模型", "vision": false, "tier": "paid" }
      ]
    }
  }
}
```

- 任何 OpenAI 兼容 API 都能接（OpenRouter、硅基流动、DeepSeek、本地 vLLM/Ollama 的 OpenAI 端点……）
- `tier: "free" | "paid"` 用于容量感知排序：装得下的免费候选永远优先于装得下的付费候选
- 可选 `contextWindow`（token 数）：声明后路由现场估算上下文大小，免费小窗口优先，装不下自动升级到最小够用候选；升上去的模型有粘性滞回——上下文压到其窗口一半以下才允许降回（防振荡、防尾部质量波动）。不填 = 窗口未知，参与兜底排序
- 容量类 400（prompt too long）不会冷却该候选，直接继续尝试更大窗口候选
- 每请求用真实 `usage.prompt_tokens` 校准估算系数，估算会越用越准
- 改完配置重启服务生效

## 和 OpenCode 集成

在 `~/.config/opencode/opencode.json` 里：

```jsonc
{
  "providers": {
    "router": {
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "http://127.0.0.1:8790/v1", "apiKey": "router-local" },
      "models": {
        "smart": {
          "capabilities": { "tools": true, "input": ["text"], "output": ["text"] },
          "limit": { "context": 1000000, "output": 16384 }
        },
        "smart-vision": {
          "capabilities": { "tools": true, "input": ["text", "image"], "output": ["text"] },
          "limit": { "context": 1000000, "output": 16384 }
        }
      }
    }
  }
}
```

然后 `/models` 里选 `router/smart`（文本）或 `router/smart-vision`（可看图）。
配合一个指向 `router/smart-vision` 的 vision 子代理，贴截图也能自动走免费视觉模型 + 降级。

## API

| 端点 | 说明 |
|---|---|
| `POST /v1/chat/completions` | 标准 OpenAI 格式，支持 stream |
| `GET /v1/models` | 列出逻辑模型 |
| `GET /health` | 健康检查 |
| `GET /__cooldown/N` | 调试用：强制冷却第 N 个候选，观察降级行为 |

每次请求记录到 `~/.config/model-router/usage.jsonl`：逻辑模型、实际服务的模型、免费/付费、是否视觉请求。

## 目录结构

```
model-router/
├── router.js                     # 全部逻辑（单文件，零依赖）
├── config.example.json           # 配置模板
├── free-model-catalog.md         # 免费模型总目录（OpenRouter/Zen/硅基流动）
├── install.sh                    # 安装脚本（三平台）
├── systemd/model-router.service  # Linux 常驻服务
├── launchd/ai.model-router.plist # macOS 常驻 agent
├── windows/install-task.bat      # Windows 计划任务
├── agents/                       # OpenCode 子代理（vision/ocr/translate/transcribe）
└── README.md
```

## 常见问题

**换端口？** 改 `config.json` 的 `listen`（格式 `host:port`），重启即可。

**长会话会自动切模型吗？** 会。每个请求现场估算上下文：免费小窗口候选装不下时自动升级到最小够用候选（messages 整段转发，内容不丢），升上去后有粘性——上下文被客户端压缩到一半以下才降回免费小窗口，全程无感。

**某个免费模型突然失效？** 把它从候选表删掉或加 `disabled`（想加就自己扩展），改完热重启。

**想加新 provider？** 候选表加一行即可，只要对方是 OpenAI 兼容接口。

**安全性**：服务只监听 127.0.0.1，不暴露局域网；API 密钥存在权限 600 的配置文件里，不经过任何第三方。

## License

MIT