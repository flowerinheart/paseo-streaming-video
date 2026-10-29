# Paseo Streaming Video

已实现并安装到本机 Paseo 0.14.0-beta.2，旧 `video-panel` 已卸载。仓库仅在本地，没有上传 GitHub。

在 Paseo 打开 MP4，选择 **流式视频 → 生成播放链接 → 在浏览器播放**。Android 使用系统浏览器，另有“复制播放链接”入口；不需要下载完整文件后再播放。已测试本机 Chrome，Android 实机入口和性能仍待验证。

采用 **H.264/yuv420p + AAC MP4、faststart、HTTP Range、原生 HTML5 video**。媒体服务只监听本机回环地址；上海 Nginx 经独立、受限 SSH 反向隧道提供 HTTPS。媒体数据不通过 Paseo 聊天 WebSocket。尾部 moov 视频在本机生成缓存副本，不改动原视频，不改变编码。

## 使用和开发

需要 Node 22+、ffmpeg/ffprobe，以及支持插件的 Paseo。

```sh
npm ci
npm run check
npm test
npm run inspect -- /absolute/path/video.mp4
```

插件服务器从 `$PASEO_HOME/streaming-video.json`（默认 `~/.paseo`）读取配置。配置示例见 [部署说明](docs/deployment.md)。静态播放器在检查时嵌入 JS 模块，避免 Paseo 打包后路径改变导致找不到 HTML。

```sh
paseo plugin install /absolute/path/paseo-streaming-video --json
paseo plugin reload streaming-video --json
```

修改 public 文件后须先执行 `npm run check`，再 reload。无需重启 Paseo daemon。

## 测试结果与边界

[本次验证记录](docs/verification.md)：148 MB 视频在本机 Chrome 点击播放后约 61 ms 呈现首帧，跳到 300 秒约 171 ms 恢复画面；上海 HTTPS 三次 9.87 MB 传输约 9.72–11.46 MB/s。这是本机测试数据，不能作为手机或公网网络的性能保证。

链接 5 分钟内首次打开有效、单次兑换；播放会话 1 小时。仅公开管理员明确允许目录中的选定视频。目录逃逸、过期授权、文件变化均拒绝访问。最多 4 个媒体传输、64 个登记视频、256 个有效授权/session；缓存默认 2 GiB，满时明确报错，不自动删除正在使用的文件。长时间使用达到登记上限可 reload 后重新生成链接。

播放期间不要修改原视频：每次媒体请求会检查文件身份，已经打开的文件不是操作系统快照。HEVC、10-bit 等编码需先转换为兼容 MP4。弱网暂无多码率自适应。

- [调研](docs/research.md)
- [架构决策](docs/adr/0001-progressive-mp4.md)
- [接口设计](docs/design.md)
- [后续 Android 和负载验收目标](docs/acceptance.md)

播放凭据、私钥、素材和原始测试截图/报告不提交到 Git。
