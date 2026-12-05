# 免费模型目录

> 整理时间：2026-12-05 ｜ 来源：OpenRouter API 元数据、OpenCode Zen 实测、硅基流动定价页
> OpenRouter / OpenCode Zen / 硅基流动三大平台免费模型盘点（2026-12）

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

| 模型 | 上下文 | 能力 | 适合做什么 |
|---|---|---|---|
| **THUDM/GLM-Z1-9B-0414** | ~32K | 文本、思考链推理（GLM-Z1 系列） | 硅基流动侧免费推理；体量小，适合子任务、头脑风暴 |

### 1.2 视觉模型

| 模型 | 上下文 | 能力 | 适合做什么 |
|---|---|---|---|
| **PaddlePaddle/PaddleOCR-VL-1.5** | ~32K | 看图 + 文档 OCR（结构化文字提取） | **截图/文档里的文字、代码、日志、表格提取**（视觉子代理 OCR 场景首选） |
| Qwen/Qwen3-VL-8B-Instruct | 32K | 看图、工具调用 | 轻量看图，速度快 |
| Qwen/Qwen3-VL-8B-Thinking | 32K | 看图、带思维链推理 | 需要"边看边想"的复杂截图分析（8B 版） |
| Qwen/Qwen3-VL-30B-A3B-Instruct | 32K | 看图、MoE 高效 | 中等体量看图（免费里比 8B 强的通用视觉） |
| Qwen/Qwen3-VL-32B-Instruct | 32K | 看图、工具调用 | **通用视觉理解免费最强**（已验证可用） |
| Qwen/Qwen3-VL-32B-Thinking | 32K | 看图、思维链 | 复杂视觉推理免费最强 |
| Qwen/Qwen3-VL-Embedding-8B | — | 视觉向量嵌入 | 以图搜图、视觉 RAG |
| Qwen/Qwen3-VL-Reranker-8B | — | 视觉重排 | 多模态检索精排 |

> 注意：硅基流动的 Qwen3-VL 系列按 token 计费，**VL-8B/30B/32B 非"免费"**——免费的是 PaddleOCR-VL-1.5（定价页标注"免费"）。上表中标注"免费"的只有 PaddleOCR-VL-1.5，其余 VL 系列是**低价模型**（约 ¥1-4/M），作为降级候选。

### 1.3 专用能力模型（全部免费不限量）

| 模型 | 能力 | 适合做什么 |
|---|---|---|
| **BAAI/bge-m3** | 多语言向量嵌入（100+ 语言） | RAG、语义搜索、相似度计算 |
| BAAI/bge-reranker-v2-m3 | 重排序 | RAG 检索精排，显著提升召回质量 |
| BAAI/bge-large-en-v1.5 | 英文向量嵌入 | 英文语料检索 |
| BAAI/bge-large-zh-v1.5 | 中文向量嵌入 | 中文语料检索 |
| **tencent/Hunyuan-MT-7B** | 翻译（支持 30+ 语言） | **专用翻译**：中英等语种互译 |
| **Kwai-Kolors/Kolors** | 文生图 | 免费图像生成 |
| **FunAudioLLM/SenseVoiceSmall** | 语音识别（多语言+情感） | **语音转文字** |
| XingChenASR V3.2 | 语音识别 | 天翼 ASR 免费转写 |
| XingChenGSR V1.0 | 语音识别 | 天翼语音转写 |
| XingChenASR-Diarize-V3.0 | 语音识别+说话人分离 | 多人会议录音转写 |
| XingChenASR V3.2-Ultra | 语音识别（大模型版） | 高质量音频转写 |
| XingChenAGI/Xing4.1-Preview | 文本对话（1M 上下文） | **你的主模型，免费** |

---

## 2. OpenCode Zen（实测全部可用）

| 模型 | 能力 | 适合做什么 |
|---|---|---|
| **opencode/deepseek-v4.1-flash-free** | 文本、工具调用、编码 | **免费编码最强**，当免费主力文本首选 |
| opencode/hy4-flash-free | 文本、工具调用 | 腾讯混元 flash，实测可用，通用备用 |
| opencode/mimo-v2.6-flash-free | 文本、工具调用 | 小米 mimo flash，实测可用，通用备用 |
| opencode/nemotron-3.5-super-vl-free | 看图（1M） | **视觉免费主力**（nemotron super-vl 免费版），vision 子代理在用 |
| opencode/nemotron-3.5-lightning-free | 文本（1M） | 轻量快速文本，实测可用 |
| opencode/big-pickle | 文本、工具调用 | Zen 实验款，能力未知，兜底用 |
| opencode/flint-40b-free | 文本、工具调用 | recursive flint 同源，备用 |
| opencode/tinsel-alpha-free | 文本、看图（1M） | stealth alpha 模式，实验性 |
| opencode/iceman-free | 文本、工具调用 | 兜底用 |
| opencode/seaglass-alpha-free | 文本、工具调用 | 兜底用 |
| opencode/subq-savant-1.4-free | 文本、工具调用 | 兜底用 |
| opencode/tidepool-alpha-free | 文本、工具调用 | 兜底用 |

> Zen 免费款上下文窗口官方未公开（nemotron 系列为 1M）；均无需 OpenCode 登录即可使用。

---

## 3. OpenRouter `:free`（每日约 20 次上限，API 元数据实测）

### 3.1 文本 / 编码

| 模型 | 上下文 | 能力 | 适合做什么 |
|---|---|---|---|
| **nvidia/nemotron-3-ultra-550b-a55b:free** | **1M** | 文本、工具调用（实测） | **免费体量最大**（550B MoE），复杂推理/长任务 |
| **nvidia/nemotron-3.5-lightning:free** | 1M | 文本、工具调用（实测） | 轻量快速，当前路由 smart 免费候选 |
| baidu/ernie-5.5-flash-preview:free | 1M | 文本 | **文心 flash，1M 长文档处理** |
| scaledown/toolcall:free | 1M | 文本、工具调用优化 | agent / 工具调用场景 |
| ~recursive/flint-latest:free | 262K | 文本 | flint 最新版，Zen flint 同源 |
| recursive/flint-v1.1:free | 262K | 文本 | flint 稳定版 |
| liquid/lfm-3-1.7b:free | 262K | 文本（1.7B 小模型） | 轻量分类、改写、格式转换等小任务 |
| openrouter/free | 200K | 文本、看图（自动路由） | **永久兜底**：自动随机选一个免费模型，永远有得用 |

### 3.2 视觉模型

| 模型 | 上下文 | 能力 | 适合做什么 |
|---|---|---|---|
| **nvidia/nemotron-3.5-super-vl:free** | **1M** | 看图、工具调用（实测准确读图） | **免费视觉最强**，当前 vision 子代理主力 |
| nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free | 256K | 看图、思维链（30B MoE） | 复杂截图"边看边推理" |
| google/gemma-4-26b-a4b-it:free | 262K | 看图 | 通用看图（MoE 高效） |
| google/gemma-4-31b-it:free | 262K | 看图 | 通用看图（稠密版） |
| particle-ai/particle-1:free | **1M** | 看图 | 超长截图/整页文档类图片 |
| stealth/tinsel-alpha | 1M | 看图 | tinsel alpha 模式（= Zen tinsel-alpha-free） |

### 3.3 音乐生成（注意：不是对话模型）

| 模型 | 上下文 | 能力 | 适合做什么 |
|---|---|---|---|
| google/lyria-3-pro-preview | 1M | 音乐生成 | 免费生成配乐（pro 版） |
| google/lyria-3-clip-preview | 1M | 音乐片段生成 | 免费生成短音乐片段 |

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

> Zen 免费款无法直接进 model-router（走 OpenCode 自己的端点），但可改用 OpenRouter 上同源的 `nvidia/*:free` 替代——功能等价。

---

## 6. 变动提醒

- OpenRouter 免费模型**变动最快**（下架/改名/限流常见），每月核对一次
- Zen 免费款数量随 OpenCode 运营调整
- 硅基流动免费模型稳定，但注意区分"免费"与"低价"（见 1.2 表注）
- 付费兜底推荐 DeepSeek-V4.1-Flash（¥2/M tokens，**凌晨 2-8 点半价**，¥1/M）