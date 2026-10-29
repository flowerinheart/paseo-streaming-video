# Paseo Streaming Video

让 Android 用户从 Paseo 点开播放链接，在浏览器中边下载边播放本机视频，并拖动进度。

**阶段：方案已选定，尚未实现可安装的播放器插件。** 这个本地仓库包含公开技术调研、架构决策、接口与验收标准，以及可执行的媒体检查工具；没有部署新的公网视频服务，也没有修改现有 Paseo 中继或 Android APK。

## 第一版方案

**H.264/AAC MP4 + faststart + HTTP byte ranges + 原生 HTML5 `<video>`。**

- Paseo 插件负责选择文件、申请播放链接和显示“在浏览器播放”；不通过 `useFileUrl` 下载完整视频。
- 视频文件服务在本机运行，只监听回环地址，按 HTTP Range 流式读取文件。
- 上海服务器的 Nginx 提供 HTTPS；独立、受限制的 SSH 反向隧道连接本机文件服务。
- 浏览器播放器使用普通 HTTPS 视频地址；Android App 的文档查看器不参与播放。
- 支持授权失效、拖动进度、取消传输和资源限额。第一版为单码率点播，不引入直播、HLS/DASH、CDN或数据库。

SDK 上游提供 `ExternalLink`，可供插件显示外部链接，但必须在实际 Android 客户端上验证其可用性。缺少这个能力时，先返回可点击的聊天链接或提供复制链接；不能据此宣称现有 APK 已经支持内嵌视频。

## 文档

- [公开调研与证据边界](docs/research.md)
- [架构决策：第一版使用渐进式 MP4](docs/adr/0001-progressive-mp4.md)
- [接口、部署和授权设计](docs/design.md)
- [性能目标、测试方法和开发顺序](docs/acceptance.md)

## 本地检查工具

需要 Node.js 22+；媒体检查另需 `ffprobe`。无 npm 运行依赖。

```sh
npm run check
npm run inspect -- /absolute/path/to/video.mp4
```

检查器只读取 MP4 顶层 box 的头部和 ffprobe 元数据，判断编码和 `moov`/`mdat` 布局，不把完整视频读入内存。它不能替代浏览器实际播放测试。

后续文件服务完成后，可以运行 HTTP Range 验证：

```sh
VIDEO_URL='https://your-server/video/assets/asset-id' \
VIDEO_COOKIE='paseo_video=session-value' npm run probe
```

不要把真实播放凭据、SSH私钥、配对链接或视频素材提交到仓库。测试结果为独立报告，未证明手机端性能已经达标。
