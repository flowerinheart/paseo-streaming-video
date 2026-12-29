# Paseo Streaming Video

**Paseo 生态的流式视频加载插件。** 从远程开发机预览大尺寸 MP4：无需等待完整下载即可播放，拖动进度按需加载。

[English](README.md) · [安装](#安装) · [原理](#原理) · [实测记录](docs/verification.md)

## 聊天内联播放（0.2.0）

桌面/Web 端会在包含本地或工作区相对媒体路径的助手回复下显示播放卡片，兼容 Better Paseo。点击 **原地播放**，视频右上角的 **全屏** 按钮可进入全屏。切换全屏保留播放会话，并保持源视频比例。原生手机客户端通过浏览器播放。

插件安装在工作区所属的 daemon 上。多主机配对时，需要逐台更新并重载插件。详见[版本变更](CHANGELOG.md)。

## 大视频，快速响应

**148 MB 视频 · 约 61 ms 首帧 · 跳到第 5 分钟约 171 ms 恢复画面**

本机 Chrome 测试中，一个约 330 秒的 MP4，在仅缓冲 **前 4.7 秒**时已呈现首帧，无需等待 148 MB 完整下载。

| 实测项目 | 结果 | 条件 |
| --- | --- | --- |
| 点击播放到呈现首帧 | **60.5 ms** | 本机 Chrome、已准备的 faststart MP4、静音自动化 |
| 跳到未缓冲的第 300 秒并呈现画面 | **170.8 ms** | 同一 148 MB / 330 秒视频 |
| 独立反向隧道 HTTPS 传输 | **9.72–11.46 MB/s** | 9.87 MB 样本完整传输三次，本机→上海→本机客户端 |

首帧与拖动进度是单次测试；吞吐为三次实测，不是 Android P95 或所有网络的保证。之后同一路径诊断复测为 11.12–11.71 MB/s。见 [测试记录](docs/verification.md) 和 [诊断证据](docs/diagnosis-2026-10-30.md)。

### 相比已有的视频播放插件

[已有 video-panel](https://github.com/ortschun/paseo-video-panel/blob/main/OVERVIEW.md) 明确说明：**播放前先从 daemon 读取完整文件**。本插件用原生浏览器播放与 HTTP Range 消除这一步整文件等待。

| | 已有 `video-panel` | 本插件 `streaming-video` |
| --- | --- | --- |
| 起播 | 等完整文件加载完 | 取得初始所需字节即可起播 |
| 大文件传输 | 通过 Paseo 文件 API 整体读取 | 独立 HTTP 流式传输和背压 |
| 拖动进度 | 使用已下载的完整文件 | HTTP Range 请求尚未缓冲的区间 |
| Android | 其文档查看器路径不支持视频 | 在 Chrome / 外部浏览器播放授权视频流 |
| 入口 | 文件内嵌查看器 | 自动准备的“在浏览器播放 / 复制播放链接”绿色按钮 |

**加速来自“整文件加载”变为“按需加载”。** 尚未做同一设备、同一网络下与旧插件的首帧对照测试，所以不宣称实测“快 N 倍”。用户已确认使用手机 Chrome，并报告之前短暂卡顿后已恢复流畅；完整的 Android 仪表化性能测试仍待完成。

## 安装

需要支持插件的 Paseo 客户端与 daemon（已测 **0.14.0**）、构建用的 Node.js **22+**，以及 daemon 机器上的 `ffmpeg` / `ffprobe`。支持 **Linux、macOS 和 Windows**。

```sh
git clone https://github.com/flowerinheart/paseo-streaming-video.git
cd paseo-streaming-video
npm ci
npm run check
npm test
paseo plugin install "$PWD" --json
```

Paseo 需开启插件（`~/.paseo/config.json` 中 `"pluginsEnabled": true`）。用包管理器安装 ffmpeg，例如 `winget install Gyan.FFmpeg`、`brew install ffmpeg` 或 `apt install ffmpeg`，然后重启 Paseo，让 daemon 读到新的 `PATH`。

### 快速开始：选择手机访问视频的方式

浏览器通过 HTTP 拉取视频，而官方中继 `relay.paseo.sh` 只转发 Paseo 自己的加密连接，所以需要下面任选一种访问方式。配置都写在可选的 `~/.paseo/streaming-video.json`（或 `$PASEO_HOME/streaming-video.json`）中。面板会显示链接走的是哪种方式；如果链接只能在 daemon 所在电脑上打开，也会给出提示。

| 方式 | 前提 | `streaming-video.json` |
| --- | --- | --- |
| **仅 daemon 所在电脑**（默认） | 无 | 不需要 |
| **同一 Wi-Fi 直连** | 手机和电脑在同一网络，防火墙放行端口 | `{"lan": true}` |
| **自有 HTTPS 入口**（Tailscale Funnel、Cloudflare Tunnel 或任意反向代理到 `127.0.0.1:9780`） | 对应工具 | `{"publicBaseUrl": "https://videos.example.com"}` |
| **自建 Paseo 中继**（远程使用推荐） | 在中继 VPS 上运行一次 `gateway/install.sh` | `{"gateway": {}}`；22 端口不通时用 `{"gateway": {"proxy": "relay"}}` |

使用网关时，地址由 Paseo 中继设置和服务器 ID 自动得出。新增电脑只需用 `node gateway/sign.mjs <CA 私钥> "<插件日志中的公钥>"` 签发证书，无需再改动 VPS。插件支持 `.mp4` 视频，以及 `.mp3`、`.wav`、`.m4a`、`.aac`、`.flac`、`.ogg`、`.opus` 音频文件，每个链接都是短时有效的一次性授权；`allowedRoots`（默认为用户主目录）可进一步限定可播放的目录。

全部配置项、Nginx 片段、网关和 Windows 说明见 [中文部署说明](docs/deployment.md) / [English deployment](docs/deployment.en.md)。

在 Paseo 打开上述音视频文件，选择 **流式媒体 → 在浏览器播放**。无需额外点击“生成链接”，“复制播放链接”同样是显眼的绿色按钮。

## 中文与英文

- 插件面板及准备错误跟随 Paseo 语言设置。
- 浏览器播放器自动识别浏览器语言，并提供 **English / 中文** 切换；浏览器允许本地存储时会保存选择。
- 其他语言回退到英文。界面和 README 同时维护中英文。

## 原理

```mermaid
flowchart LR
    P[Paseo 文件面板] -->|申请链接，仅元数据| O[本机插件源站]
    P -->|打开授权链接| B[浏览器原生视频播放器]
    B -->|HTTPS + HTTP Range| H[HTTPS 反向代理]
    H -->|内置 SSH 反向隧道| O
    O -->|有界文件流| F[原始 faststart MP4 或缓存副本]
```

**H.264 / yuv420p + AAC MP4 → faststart → HTTP Range → HTML5 video。** 不需要整文件 Blob、base64、HLS/DASH、GPU、数据库或播放器 SDK。尾部 moov 视频使用 `-c copy +faststart` 在本机重新封装，源视频不变，不转换编码。

源站仅监听 **127.0.0.1**，只能登记管理员明确允许目录内的选定常规文件。URL fragment 中的短期单次 grant 换取限定到单个视频的 HttpOnly session cookie；HTTPS cookie 使用 Secure。公网没有任意路径登记接口，文件变更使后续请求失效。

## 限制与排查

- 首版支持已完成 MP4 点播。HEVC、10-bit 或不兼容音轨需要先转换；没有自动转码或多码率自适应。
- 播放链接 **5 分钟内首次打开有效**，会话 **1 小时**。刷新已使用的链接或打开旧页面可能失败，请从 Paseo 重新打开文件面板；插件 reload 会使已有链接和会话失效。
- 上限：**4** 个媒体并发、**64** 个登记视频、**256** 个有效 grant/session，默认 **2 GiB** 转封装缓存。缓存满时明确报错，不自动删除正在使用的文件。
- 播放时不要修改原视频；已打开的文件不是不可变文件系统快照。
- 可选有界诊断记录传输结果、缓冲及丢帧，见 [部署说明](docs/deployment.en.md#diagnostics)。凭据、视频素材及原始日志不进入 Git。
- 手机卡顿需查看手机端 HTTP、缓冲与丢帧证据，不能仅凭桌面吞吐推断。

## 开发

```sh
npm run check
npm test
npm run inspect -- /path/video.mp4
paseo plugin reload streaming-video --json
```

修改播放器或翻译后先执行 `npm run check` 重新生成嵌入资源，再 reload。测试自建小视频，不使用或提交用户素材。

[调研](docs/research.md) · [架构决策](docs/adr/0001-progressive-mp4.md) · [接口设计](docs/design.md) · [后续验收目标](docs/acceptance.md)

社区插件，非 Paseo 官方组件。

## 音频预览

支持 MP3、PCM WAV（包括 16-bit PCM 和 float32）、AAC（M4A/ADTS）、FLAC、Vorbis/Opus OGG 和 OPUS。音频使用浏览器原生 audio 控件，支持播放、暂停、音量和拖动进度；HTTP Range 按需读取原文件，不重新编码。MP3/M4A 的内嵌封面图片不会被当作视频轨道拦截。浏览器不支持的编码会明确报错，不做自动转码。

AAC/M4A 播放需要浏览器具备 AAC 解码支持；当前自动化测试用的 Chromium 不具备该解码器，已实测通过的是 MP3、PCM WAV、FLAC、OGG 和 OPUS。
