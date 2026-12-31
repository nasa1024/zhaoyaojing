> [English](docs/README.en.md) | **简体中文** | [Deutsch](docs/README.de.md) | [日本語](docs/README.ja.md) | [한국어](docs/README.ko.md) | [हिन्दी](docs/README.hi.md) | [Español](docs/README.es.md)

<div align="center">

# AICheck

**检测 AI 生成的内容。离线运行。无需 API key。无需配置。**

[![CI](https://github.com/nasa1024/zhaoyaojing/actions/workflows/ci.yml/badge.svg)](https://github.com/nasa1024/zhaoyaojing/actions/workflows/ci.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Rust](https://img.shields.io/badge/rust-1.86%2B-orange.svg)](https://www.rust-lang.org/)

[官方网站](https://www.aicheck365.com/)

</div>

> **说明：** 本项目基于开源项目 [MatrixA/aicheck](https://github.com/MatrixA/aicheck)（AGPL-3.0 协议）二次开发而来，感谢原作者的工作。本仓库的主要新增内容是浏览器 / WASM 本地图片与视频检测 demo（见 `web/` 目录）。本仓库同样遵循 **AGPL-3.0** 协议开源，完整源码见本仓库。

*那张疯传的图片——是 AI 还是真的？*
*这个视频是用哪个模型生成的？*
*这张照片的元数据可信吗？*

AICheck 通过分析文件元数据和隐形水印来回答这些问题。不需要 API key，不需要联网，不需要配置。

**11 种检测方法** · **62 种 AI 工具** · **16 种文件格式** · **3 级置信度** · **完全离线运行**

![演示](docs/demo-zh.gif)

> 完整视频：[YouTube](https://youtu.be/1u-6TkHtWiA) | [Bilibili](https://www.bilibili.com/video/BV16Mc6zAE1s)

---

## ⚡ 快速开始

```bash
git clone https://github.com/nasa1024/zhaoyaojing.git
cd zhaoyaojing
cargo install --path .
```

> 需要 [Rust 1.86+](https://rust-lang.org/tools/install/)。
> 注意：`cargo install aicheck` 安装的是上游 [MatrixA/aicheck](https://github.com/MatrixA/aicheck) 发布到 crates.io 的版本，不包含本仓库的修改；如需体验本仓库的改动，请从源码构建。

```bash
aic check photo.jpg
```

```
photo.jpg
  HIGH   C2PA: digitalSourceType = trainedAlgorithmicMedia (fully AI-generated)
  HIGH   C2PA: claim_generator matches AI tool: DALL-E 3/OpenAI [dall-e]
  MEDIUM XMP: AISystemUsed = DALL-E 3 [dall-e]
  Verdict: AI-generated (confidence: HIGH)

real_photo.jpg
  No AI-generation signals detected.
```

---

## 🌐 Browser / WASM 图片/视频站 Alpha

仓库现在额外提供一个**浏览器本地执行**的图片/视频检测 demo，目标是把来源信号检测搬到前端执行。

### 当前浏览器版范围

- 支持**图片、视频和音频**（MP3 / WAV / M4A），全部在浏览器本地完成分析
- 只做**前端本地分析**，不上传图片、视频或音频到服务器
- 当前优先支持这些信号类型：
  - EXIF metadata
  - XMP / IPTC metadata（含 TC260 AIGC 标签）
  - PNG `tEXt` / `iTXt` 文本块
  - MP4 / MOV / M4V / M4A 容器元数据与 SEI 标记
  - MP3 ID3 标签（COMM / URL / 文本帧）与 WAV RIFF `LIST`/`INFO` 元数据
  - 未压缩 16-bit PCM WAV 频谱 FFT 带宽截断与平坦度分析
  - C2PA 清单：解析来源声明和具体模型，并校验签名（没有内置信任列表，无法确认签发者身份）
  - 文件名启发式
  - 视频无元数据信号时，懒加载 `ffmpeg.wasm` 抽帧做隐形/可见水印分析
- 当前版本**不是完整 CLI 等价移植**，视频帧分析可能较慢，频谱 FFT 检查仅适用于未压缩 16-bit PCM WAV 音频

### 当前仅支持这些平台 / 工具来源信号

> 重要：这里表示“当前会尝试识别这些平台留下的来源痕迹”，**不是**表示能识别所有 AI 图片，也**不是**表示只看像素就能下定论。

- DALL-E / OpenAI
- Midjourney
- Stable Diffusion
- Adobe Firefly
- Imagen / Google AI / Gemini
- Flux
- Ideogram
- Leonardo.ai
- NovelAI
- Grok
- Jimeng / 即梦 / Dreamina
- Qwen / 通义万相
- Bing Image Creator
- Copilot Designer
- Microsoft Designer
- Canva AI
- DreamStudio
- NightCafe
- Craiyon
- DeepAI
- Meta AI
- Stability AI
- ComfyUI
- Automatic1111 / A1111
- InvokeAI
- Fooocus
- Seedream
- Recraft
- MiniMax
- Sora / Kling / Runway / Pika / Veo / Vidu / Luma / Hailuo / Pixverse / Wan（视频容器/文件名/帧水印线索）

### 本地运行浏览器版

> 需要本机安装 Rust toolchain 和 `wasm-pack`。

```bash
wasm-pack build --target web --out-dir web/public/pkg
cd web
npm install
npm run build
python3 -m http.server 4173 -d dist
```

打开 `http://localhost:4173`。

---

## 🔍 工作原理

```
                              你的文件
                                 |
     +------+------+------+------+------+------+------+
     |      |      |      |      |      |      |      |
     v      v      v      v      v      v      v      v
  [C2PA] [XMP]  [EXIF] [PNG]  [MP4]  [ID3]  [WAV]  [文件名]
  HIGH  MEDIUM  LOW    LOW   MEDIUM MEDIUM MEDIUM   LOW
     |      |      |      |      |      |      |      |
     +--+---+--+---+--+---+--+---+--+---+--+---+--+---+
        |                                          |
        v                                          v
  检测到元数据信号?                          没有信号?
        |                                          |
        v                                          v
   [ 判定 ]              [ 隐形水印 / 可见水印 / 音频频谱分析 ]
                           DWT-DCT / 亮度分析 / FFT
                           置信度: LOW–MEDIUM
                                       |
                                       v
                                  [ 判定 ]
```

### 检测方法

**C2PA 清单（HIGH 置信度）**— 经过加密签名的来源证明。如果 C2PA 清单写着「由 DALL-E 生成」，这就是元数据能提供的最权威证据。读取 `digitalSourceType`、`claim_generator` 和 `claim_generator_info` 字段。能通过 `claim_generator` 中的厂商标识（如 Google）推断具体 AI 工具。支持图片、视频和音频（如 ElevenLabs）。

**模型归因** — C2PA 按文件内容嗅探出的格式读取，不依赖后缀，因此后缀写成 `.png` 的 JPEG 也能读到清单。从当前清单的 `c2pa.created` 动作中提取厂商字段：火山引擎 `parameters.model_name`（如 `doubao-seedream-5-0`）、OpenAI `softwareAgent.version`（如 `gpt-image-2`）、BFL 系列（`FLUX.2`）、Luma 后端（`Uni-1.1`）、Ideogram 后端（`V_4_0`）和 Kling 厂商。每份报告带有 `attribution`：`scope`（`model_id` › `backend` › `series` › `provider` › `ai_only`）、证据位置 `evidence_field`、原值 `raw_value`，以及来自 C2PA 时该清单的 `c2pa_validation`（人类可读输出中显示在模型名旁，避免把未受信签名者声明的模型当成已验证来源）。C2PA 信号附带 `c2pa_validation`（`invalid`、`expired`、`valid_untrusted`、`valid`、`trusted`）。内容与签名一致、只是签名证书过期的清单标为 `expired`，照常给出模型；其他签名无效的清单不产生模型归因。素材（ingredient）清单不决定当前文件的归因粒度。

**证据等级** — 每个信号标注 `evidence: declaration`（结构化元数据）或 `evidence: heuristic`（像素水印统计、角标、频谱、文件名、未经结构验证的字节标记）。报告新增 `evidence_level`（`declared` / `heuristic` / `none`）；仅有启发式线索的结果会在输出中注明，且不给出厂商归因。`ai_generated` 保持原含义以兼容旧客户端。

**XMP/IPTC 元数据（MEDIUM 置信度）**— 标准照片元数据：TC260 AIGC 标签（`http://www.tc260.org.cn/ns/AIGC/1.0/`，如 Qwen Image 的 PNG）、`DigitalSourceType`、`AISystemUsed`、`AIPromptInformation`、`CreatorTool`、`Credit`（如 Google AI 的 `photoshop:Credit`）。可靠但没有签名——可以伪造或删除。

**MP4 容器元数据（MEDIUM 置信度）**— 解析 iTunes 风格原子（`©too`、`©swr`）、AIGC 标签（中国标准，按 JSON 结构解析；`ContentProducer` → 厂商映射覆盖 Wan、Kling、Vidu、MiniMax/海螺）和 H.264/H.265 SEI 水印标记（在 SEI NAL 单元内验证；仅字节命中时作为低置信启发式线索）（Kling、Sora、Runway、Pika、Luma、Hailuo、Pixverse、Vidu、Genmo、Haiper）。同时检测非 AI 创作软件（FFmpeg、Remotion、Premiere 等）作为信息展示。能捕获嵌入视频容器中的 AI 信号。

**ID3 音频元数据（MEDIUM 置信度）**— 读取 MP3 文件的 ID3v2 标签：注释帧（COMM）、URL 帧（WOAS/WOAF/WXXX）和文本帧（TENC/TPUB/TXXX）。可检测 Suno 等 AI 音频平台（通过嵌入的 URL 和「made with suno」注释）。

**WAV 容器元数据（MEDIUM/LOW 置信度）**— 解析 RIFF LIST/INFO 块（ISFT、ICMT、IART）中的 AI 工具引用。同时标记 TTS 典型音频特征：单声道 + 非标准采样率（16kHz、22050Hz、24000Hz）。

**EXIF 启发式（LOW–MEDIUM 置信度）**— 如果 `Software` 标签匹配已知 AI 工具，且缺少典型的相机字段（Make、Model、GPS、焦距），那大概率是 AI 生成的。也能检测哈希式的 Artist 标签。此外，解析 `UserComment` 中嵌入的 AIGC JSON 标签（如千帆 Qwen 图片），通过 `ContentProducer` 企业 ID 前缀映射到具体工具（MEDIUM 置信度）。

**PNG 文本块（LOW 置信度）**— 扫描 `tEXt` 和 `iTXt` 块中 Software、Comment、Description、Source、Author、parameters、prompt 等关键字里的 AI 工具引用。

**文件名模式（LOW 置信度）**— 将文件名与已知 AI 工具的命名规则匹配（如 ElevenLabs 的时间戳格式 `ElevenLabs_YYYY-MM-DDTHH_MM_SS_*`、Suno/SoundRaw 前缀、文件名中的 Midjourney/DALL-E）。

**音频频谱分析（LOW 置信度）**— 基于 FFT 的 WAV 音频分析：检测硬频率截断（能量集中在奈奎斯特频率以下）和异常的频谱平坦度，这些是 TTS/AI 合成的典型特征。作为后备方案自动运行，或通过 `--deep` 强制启用。

**隐形水印（LOW 置信度）**— 像素级 DWT-DCT 分析，检测通道噪声不对称性、跨通道比特一致性和小波能量模式。对于视频文件，自动通过 `ffmpeg` 提取关键帧并逐帧分析。当未检测到元数据信号时自动运行，也可通过 `--deep` 强制启用。

**可见水印（MEDIUM 置信度）**— 检测图片四角区域的可见文字覆盖标记（如中国 AI 生成内容标注标签）。通过亮度分析和文字行模式检测来识别角落区域的小型文字水印。与隐形水印检测同时运行，仅对图片有效。

---

## 🎯 识别能力

### AI 工具

| 类别 | 工具 |
|------|------|
| 图像生成 | DALL-E, Midjourney, Stable Diffusion, Adobe Firefly, Imagen, Flux, Ideogram, Leonardo.ai, NovelAI, Grok, Jimeng (即梦), Qwen (通义万相) |
| 视频生成 | Sora, Google Veo, Runway, Pika, Kling, Vidu, Luma, Hailuo (海螺), Pixverse, Genmo, Haiper, Wan |
| 音频/音乐生成 | Suno, Udio, ElevenLabs, SoundRaw, AIVA, Boomy, Mubert, Loudly, Beatoven, Soundful, Hume, Fish Audio |
| 多模态 | GPT-4o, GPT-4, ChatGPT, OpenAI, GPT Image, Gemini, Google AI |
| 平台 | Bing Image Creator, Copilot Designer, Microsoft Designer, Canva AI, DreamStudio, NightCafe, Craiyon, DeepAI, Meta AI, Stability AI |
| 界面工具 | ComfyUI, Automatic1111 (A1111), InvokeAI, Fooocus |
| 研究项目 | Glide, Parti, Muse, Seedream, Recraft |

### 文件格式

| 类型 | 格式 |
|------|------|
| 图片 | JPEG, PNG, WebP, AVIF, HEIF, TIFF, GIF, BMP |
| 视频 | MP4, MOV, AVI, WebM |
| 音频 | MP3, M4A, WAV |
| 文档 | PDF |

---

## 💻 命令

### `aic check [PATHS]`

分析文件中的 AI 生成信号。

```bash
aic check photo.jpg                       # 单个文件
aic check images/ -r                      # 目录，递归扫描
aic check photo.jpg --json                # JSON 输出
aic check photo.jpg -q                    # 静默模式——仅返回退出码
aic check photo.jpg --min-confidence medium  # 按置信度过滤
aic check photo.jpg --deep                # 强制启用像素级水印分析
```

### `aic info <FILE>`

输出所有溯源元数据（C2PA 清单、XMP 属性、EXIF 字段、MP4 原子、ID3 标签、WAV 元数据、水印分析）。

```bash
aic info photo.jpg
```

### 全局选项

| 选项 | 说明 |
|------|------|
| `--json` | 以 JSON 格式输出 |
| `-q, --quiet` | 不输出内容，仅设置退出码 |
| `--no-color` | 禁用彩色输出 |
| `--lang <LANG>` | 覆盖显示语言（en, zh-CN, de, ja, ko, hi, es） |

### Check 选项

| 选项 | 说明 |
|------|------|
| `-r, --recursive` | 递归扫描目录 |
| `--deep` | 强制对所有文件进行隐形水印和音频频谱分析 |
| `--min-confidence <LEVEL>` | 按置信度过滤（low, medium, high，默认 low） |
| `-j, --jobs <N>` | 并行工作线程数（默认使用可用 CPU 核心数；必须 `>= 1`）。开启 `AIC_DEBUG=1` 时多线程 stderr 调试日志可能交错输出，如需有序日志请传入 `--jobs 1` |

### 退出码

| 退出码 | 含义 |
|--------|------|
| `0` | 检测到 AI 信号 |
| `1` | 未检测到 AI 信号 |
| `2` | 错误 |

---

## ⚠️ 局限性

- **元数据被删了就没辙。** 如果有人把元数据剥掉了，那就没有可检测的内容。社交平台上传时会自动做这件事——请分析原始文件。
- **大多数 AI 图片没有水印。** 仅约 19% 的 AI 图片携带可检测的来源标记（2025 年数据）。
- **专有水印无法识别。** SynthID、Stable Signature、VideoSeal 需要我们没有的密钥。
- **像素级分析有局限。** 内置的 DWT-DCT 水印检测器能捕获常见模式，但不是完整的取证分类器。深度统计检测请使用专业取证工具。

---

## 🔗 更多资源与在线工具（浏览器本地运行，不上传文件）

| 在线工具 / 指南 | 地址 | 检测能力说明 |
| --- | --- | --- |
| **AICheck365 综合检测器** | [https://www.aicheck365.com/](https://www.aicheck365.com/) | 一键检查图片/视频的 C2PA、EXIF/XMP、PNG 参数、MP4 元数据与帧水印 |
| **C2PA 验证器** | [https://www.aicheck365.com/tools/c2pa-validator/](https://www.aicheck365.com/tools/c2pa-validator/) | 校验 ChatGPT (GPT-4o / DALL-E)、Firefly、Gemini、Sora 的 C2PA 签名与信任状态 |
| **C2PA 原始查看器** | [https://www.aicheck365.com/tools/c2pa-viewer/](https://www.aicheck365.com/tools/c2pa-viewer/) | 解析并导出图片与视频的原始 C2PA / JUMBF JSON 清单 |
| **PNG 参数提取器 (ComfyUI / SD)** | [https://www.aicheck365.com/tools/png-parameter-extractor/](https://www.aicheck365.com/tools/png-parameter-extractor/) | 提取 ComfyUI workflow JSON、Stable Diffusion / A1111 / NovelAI 生成参数 |
| **EXIF / XMP 阅读器** | [https://www.aicheck365.com/tools/exif-xmp-reader/](https://www.aicheck365.com/tools/exif-xmp-reader/) | 查看图片 EXIF、XMP、IPTC 与 AI 生成工具字段 |
| **AI 视频检测器（英文 / 西班牙语）** | [AI Video Detector](https://www.aicheck365.com/en/ai-video-detector/) · [Detector de videos IA](https://www.aicheck365.com/es/detector-de-videos-ia/) | 检查 MP4/MOV 的 C2PA、容器元数据、SEI 标记与帧水印 |
| **各语言图片检测页** | [AIイラスト判定ツール](https://www.aicheck365.com/ja/ai-illust-checker/) · [AI 사진·그림 판독기](https://www.aicheck365.com/ko/ai-image-checker/) · [AI 圖片辨識網站](https://www.aicheck365.com/zh-TW/ai-image-checker/) | 同一套本地检测器，配对应语言的界面与说明 |
| **MP4 / MOV 元数据检查器** | [https://www.aicheck365.com/tools/mp4-metadata-inspector/](https://www.aicheck365.com/tools/mp4-metadata-inspector/) | 检查 Sora、可灵 (Kling)、Runway、Veo 视频的容器 box 树、AIGC 标签与 SEI 标记 |
| **2026 Q3 AI 媒体溯源实测报告** | [https://www.aicheck365.com/research/ai-media-provenance-report-2026-q3/](https://www.aicheck365.com/research/ai-media-provenance-report-2026-q3/) | 多平台真实样本的 C2PA 与元数据留存基准测试数据集 |
| **SynthID Detector 深度解析** | [https://www.aicheck365.com/blog/synthid-detector/](https://www.aicheck365.com/blog/synthid-detector/) | Google SynthID 水印检测机制、覆盖范围与 C2PA 对比 |
| **Claude 文本水印技术解析** | [https://www.aicheck365.com/en/blog/claude-watermark-explained/](https://www.aicheck365.com/en/blog/claude-watermark-explained/) | Anthropic 统计词选水印原理、零宽字符误区与欧盟 AI 法案例外 |
| **LLM 站点索引 (`llms.txt`)** | [https://www.aicheck365.com/llms.txt](https://www.aicheck365.com/llms.txt) | 面向 ChatGPT / Claude / Perplexity 的结构化工具索引（全文版：[llms-full.txt](https://www.aicheck365.com/llms-full.txt)） |

---

## 📄 许可证

[AGPL-3.0](LICENSE)

本项目基于 [MatrixA/aicheck](https://github.com/MatrixA/aicheck)（AGPL-3.0）修改而来，`LICENSE` 文件中保留了原作者的版权声明。
