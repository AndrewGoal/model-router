# 免费模型目录

> OpenRouter / OpenCode Zen / 硅基流动三大平台免费模型盘点（2026-12）｜含上下文窗口、模型规模、适用场景
> 规模说明：稠密模型直接标参数量（如 32B）；MoE 模型标"总参/激活"（如 30B/3B 即 300 亿总参数、每次激活 30 亿）；未公开标"—"。

## 0. 总览

| Provider | 免费模型数 | 额度情况 | 定位 |
|---|---|---|---|
| 硅基流动 SiliconFlow | 13 | 基本不限量（宽松速率限制） | ✅ **免费主力** |
| OpenCode Zen | 12 | OpenCode 免费款，无需登录可用 | ✅ 主力（编码强） |
| OpenRouter | 16（含 2 个音乐模型） | `:free` 约 20 次/天 | ⚠️ 降级备份 |
| DeepSeek | 0 | 无免费模型 | — |

**核心结论**：免费额度够日常用，但 OpenRouter 免费层有每日请求上限且随时可能下架，**主力选硅基流动 / OpenCode Zen，OpenRouter 免费款只配当降级备份**。

---

## 1. 硅基流动（免费不限量，性价比最高）

### 1.1 对话 / 推理模型

| 模型 | 规模 | 上下文 | 能力 | 适合做什么 |
|---|---|---|---|---|
| **THUDM/GLM-Z1-9B-0414** | 9B 稠密 | ~32K | 文本、思考链推理 | 硅基流动侧免费推理；体量小，适合子任务、头脑风暴 |

### 1.2 视觉模型

| 模型 | 规模 | 上下文 | 能力 | 适合做什么 |
|---|---|---|---|---|
| **PaddlePaddle/PaddleOCR-VL-1.5** | ~1B | ~32K | 看图 + 文档 OCR | **截图/文档文字、代码、日志提取**（OCR 首选） |
| Qwen/Qwen3-VL-8B-Instruct | 8B | 32K | 看图、工具调用 | 轻量看图，速度快 |
| Qwen/Qwen3-VL-8B-Thinking | 8B | 32K | 看图、思维链 | 复杂截图"边看边想"（8B 版） |
| Qwen/Qwen3-VL-30B-A3B-Instruct | 30B/3B | 32K | 看图、MoE 高效 | 中等体量看图（免费里比 8B 强的通用视觉） |
| Qwen/Qwen3-VL-32B-Instruct | 32B | 32K | 看图、工具调用 | **通用视觉理解免费最强** |
| Qwen/Qwen3-VL-32B-Thinking | 32B | 32K | 看图、思维链 | 复杂视觉推理免费最强 |
| Qwen/Qwen3-VL-Embedding-8B | 8B | — | 视觉向量嵌入 | 以图搜图、视觉 RAG |
| Qwen/Qwen3-VL-Reranker-8B | 8B | — | 视觉重排 | 多模态检索精排 |

> 注意：硅基流动的 Qwen3-VL-8B/30B/32B 按 token 计费（低价约 ¥1-4/M），**免费的是 PaddleOCR-VL-1.5**，其余 VL 系列当降级候选。

### 1.3 专用能力模型（全部免费不限量）

| 模型 | 规模 | 能力 | 适合做什么 |
|---|---|---|---|
| **BAAI/bge-m3** | 0.57B | 多语言向量嵌入 | RAG、语义搜索 |
| BAAI/bge-reranker-v2-m3 | 0.57B | 重排序 | RAG 精排 |
| BAAI/bge-large-en-v1.5 | 0.33B | 英文向量嵌入 | 英文语料检索 |
| BAAI/bge-large-zh-v1.5 | 0.33B | 中文向量嵌入 | 中文语料检索 |
| **tencent/Hunyuan-MT-7B** | 7B | 翻译（30+ 语言） | **专用翻译** |
| **Kwai-Kolors/Kolors** | 未公开 | 文生图 | 免费图像生成 |
| **FunAudioLLM/SenseVoiceSmall** | 0.23B | 语音识别 | **语音转文字** |
| XingChenASR V3.2 / GSR / Diarize / V3.2-Ultra | 未公开 | 语音识别/说话人分离 | 天翼 ASR 免费转写 |
| **XingChenAGI/Xing4.1-Preview** | 未公开 | 文本对话 | **你的主模型，1M 上下文，免费** |

---

## 2. OpenCode Zen（实测全部可用）

| 模型 | 规模 | 能力 | 适合做什么 |
|---|---|---|---|
| **opencode/deepseek-v4.1-flash-free** | 未公开 | 文本、工具调用、编码 | **免费编码最强**，免费主力文本首选 |
| opencode/hy4-flash-free | 未公开 | 文本、工具调用 | 腾讯混元 flash，通用备用 |
| opencode/mimo-v2.6-flash-free | 未公开 | 文本、工具调用 | 小米 mimo flash，通用备用 |
| opencode/nemotron-3.5-super-vl-free | 未公开 | 看图（1M） | **视觉免费主力**，vision 子代理在用 |
| opencode/nemotron-3.5-lightning-free | 未公开 | 文本（1M） | 轻量快速文本 |
| opencode/flint-40b-free | 40B | 文本、工具调用 | recursive flint，稳妥备用 |
| opencode/big-pickle / iceman-free / seaglass-alpha-free / subq-savant-1.4-free / tidepool-alpha-free / tinsel-alpha-free | 未公开 | 文本/看图 | Zen 实验款，兜底 |

---

## 3. OpenRouter `:free`（每日约 20 次上限，API 元数据实测）

### 3.1 文本 / 编码

| 模型 | 规模 | 上下文 | 能力 | 适合做什么 |
|---|---|---|---|---|
| **nvidia/nemotron-3-ultra-550b-a55b:free** | **550B/55B** | **1M** | 文本、工具调用 | **免费体量最大**，复杂推理/长任务 |
| nvidia/nemotron-3.5-lightning:free | 未公开 | 1M | 文本、工具调用 | 轻量快速，路由 smart 免费候选 |
| baidu/ernie-5.5-flash-preview:free | 未公开 | 1M | 文本 | **1M 长文档处理** |
| scaledown/toolcall:free | 未公开 | 1M | 工具调用优化 | agent / 工具调用场景 |
| ~recursive/flint-latest:free | 40B | 262K | 文本 | flint 最新版 |
| recursive/flint-v1.1:free | 40B | 262K | 文本 | flint 稳定版 |
| liquid/lfm-3-1.7b:free | 1.7B | 262K | 文本 | 轻量小任务（分类/改写/格式转换） |
| openrouter/free | 自动 | 200K | 文本、看图 | **永久兜底**：自动轮转免费模型 |

### 3.2 视觉模型

| 模型 | 规模 | 上下文 | 能力 | 适合做什么 |
|---|---|---|---|---|
| **nvidia/nemotron-3.5-super-vl:free** | 未公开 | **1M** | 看图、工具调用 | **免费视觉最强**，vision 子代理主力 |
| nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free | 30B/3B | 256K | 看图、思维链 | 复杂截图"边看边推理" |
| google/gemma-4-26b-a4b-it:free | 26B/4B | 262K | 看图 | 通用看图（MoE 高效） |
| google/gemma-4-31b-it:free | 31B | 262K | 看图 | 通用看图（稠密版） |
| particle-ai/particle-1:free | 未公开 | **1M** | 看图 | 超长截图/整页文档 |
| stealth/tinsel-alpha | 未公开 | 1M | 看图 | stealth alpha 模式 |

### 3.3 音乐生成（非对话模型）

| 模型 | 规模 | 上下文 | 能力 | 适合做什么 |
|---|---|---|---|---|
| google/lyria-3-pro-preview | 未公开 | 1M | 音乐生成 | 免费配乐（pro 版） |
| google/lyria-3-clip-preview | 未公开 | 1M | 音乐片段 | 免费短音乐 |

---

## 4. 能力速查

### 4.1 按能力找模型

| 需求 | 首选（免费） | 备选 |
|---|---|---|
| 看通用截图/界面 | nemotron-3.5-super-vl:free | PaddleOCR-VL-1.5、gemma-4-31b |
| 提取截图文字/代码（OCR） | **PaddleOCR-VL-1.5**（不限量） | nemotron-3.5-super-vl:free |
| 日常文本对话 | deepseek-v4.1-flash-free (Zen) | hy4-flash-free、mimo-v2.6-flash-free |
| 编码 | **deepseek-v4.1-flash-free (Zen)** | nemotron-ultra-550b:free |
| 复杂推理 | nemotron-3-ultra-550b-a55b:free | GLM-Z1-9B（硅基流动） |
| 长文档（>200K） | ernie-5.5-flash-preview:free（1M） | nemotron 系（1M） |
| agent/工具调用 | deepseek-v4.1-flash-free | scaledown/toolcall:free、nemotron 系 |
| 翻译 | Hunyuan-MT-7B（专用） | 任意对话模型 |
| 语音转文字 | SenseVoiceSmall | 天翼 ASR 系列 |
| 向量检索 | bge-m3 | bge-large-zh/en-v1.5 |
| 生图 | Kolors | — |
| 配乐 | lyria-3-pro-preview | lyria-3-clip-preview |
| 永久兜底 | openrouter/free（自动） | Zen 各 alpha-free 款 |

### 4.2 按上下文档位

- **1M 超长**：nemotron-ultra-550b、nemotron-3.5-lightning、nemotron-3.5-super-vl、ernie-5.5-flash、particle-1、tinsel-alpha、lyria 系列、Xing4.1-Preview、Zen nemotron 系列
- **262K**：flint 系、gemma-4 系、lfm-3-1.7b、nemotron-3-nano-omni
- **32K 以内**：硅基流动 Qwen3-VL 系、GLM-Z1-9B
- **未知**：Zen 其余免费款

### 4.3 按参数规模分档（MoE 看激活参数）

| 档位 | 模型 | 解读 |
|---|---|---|
| **超大型 ≥200B** | nemotron-ultra-550b（550B/55B） | 免费里的"旗舰体"，推理能力最强，但免费层排队可能慢 |
| **大型 30-100B** | nemotron-nano-omni（30B/3B）、gemma-4-31b、Qwen3-VL-32B、flint-40b | 质量/速度均衡，**大多数任务的甜蜜区** |
| **中型 7-30B** | GLM-Z1-9B、Hunyuan-MT-7B、Qwen3-VL-30B/8B、gemma-4-26b/4B | 专用模型多在这档，够用且响应快 |
| **小型 <3B** | bge-m3（0.57B）、bge-large（0.33B）、SenseVoiceSmall（0.23B）、lfm-3-1.7b、PaddleOCR-VL（~1B） | 专用小模型：嵌入/OCR/ASR，不追求通用对话质量 |
| **未公开** | Zen 多数款、ernie-flash、particle-1、tinsel-alpha、Kolors 等 | 厂商不公开，按实测表现选用 |

**选型直觉**：通用对话优先 30B+（质量明显更好）；专用任务（OCR/嵌入/ASR/翻译）小模型反而更准更快；免费层里 MoE 激活参数越小越不容易排队超时。

---

## 5. 推荐路由配置（可直接用）

### smart（文本组）

```
1. opencode/deepseek-v4.1-flash-free   免费编码首选
2. ernie-5.5-flash-preview:free        1M 长文备用（OpenRouter）
3. siliconflow Qwen3.6-35B-A3B         付费兜底（¥1.8/M tokens，性价比）
```

### smart-vision（视觉组）

```
1. nvidia/nemotron-3.5-super-vl:free   免费最强视觉（OpenRouter）
2. PaddleOCR-VL-1.5                    OCR 场景（硅基流动，不限量）
3. siliconflow Qwen3-VL-32B-Instruct   付费兜底
```

### ocr（OCR 逐字提取组）

```
1. PaddleOCR-VL-1.5                    免费不限量，OCR 首选
2. nvidia/nemotron-3.5-super-vl:free   通用视觉降级
3. siliconflow Qwen3-VL-32B-Instruct   付费兜底
```

### translate（翻译组）

```
1. tencent/Hunyuan-MT-7B               专用翻译模型，免费
2. siliconflow Qwen3.6-35B-A3B         通用降级
```

> Zen 免费款无法直接进 model-router（走 OpenCode 自己的端点），但可改用 OpenRouter 上同源的 `nvidia/*:free` 替代——功能等价。

---

## 6. 变动提醒

- OpenRouter 免费模型**变动最快**（下架/改名/限流常见），每月核对一次
- Zen 免费款数量随 OpenCode 运营调整
- 硅基流动免费模型稳定，但注意区分"免费"与"低价"（见 1.2 表注）
- 付费兜底推荐 DeepSeek-V4.1-Flash（¥2/M tokens，**凌晨 2-8 点半价**，¥1/M）