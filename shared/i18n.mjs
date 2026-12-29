export const messages = {
  en: {
    panelTitle: "Streaming Media",
    hint: "Stream in your browser and seek without downloading the whole file.",
    preparing: "Preparing browser playback…",
    retrying: "Retrying…",
    retry: "Retry",
    open: "Play in browser",
    copy: "Copy playback link",
    copied: "Link copied",
    copyFailed: "Could not copy the link",
    openFailed: "Copy the link and open it in your browser.",
    pageTitle: "Paseo Streaming Media",
    checking: "Checking playback link…",
    playing: "Playing",
    paused: "Paused",
    ended: "Playback finished",
    buffering: "Buffering…",
    seeked: "Position updated",
    ready: "Press play. Seek to load the part you need.",
    videoFailed:
      "Media could not load. Reopen the file in Paseo for a fresh link, or check browser codec support.",
    language: "Language",
    allowedRoots: "Configure allowed media directories first.",
    serviceError: "Media service error",
    grantLimit: "Too many active playback links. Try again later.",
    outsideRoots: "Media is outside the allowed directories.",
    mp4Only: "Supported files: MP4, MP3, WAV, M4A, AAC, FLAC, OGG and OPUS.",
    regularFile: "A regular media file is required.",
    assetLimit: "Too many registered media files. Reload the plugin.",
    unsupportedCodec:
      "Use H.264 / yuv420p + AAC MP4, MP3, PCM WAV, AAC (M4A/ADTS), FLAC or Vorbis/Opus OGG.",
    cacheSize:
      "Video exceeds the cache budget. Convert it to faststart MP4 first.",
    cacheFull: "Cache is full. Remove unused cache files and try again.",
    sourceChanged: "File changed during preparation. Try again.",
    originMismatch: "Origin does not match.",
    requestTooLarge: "Request is too large.",
    invalidRequest: "Invalid request",
    expiredLink:
      "Link expired or was already used. Reopen the file in Paseo for a fresh link.",
    notFound: "Not found",
    expiredSession:
      "Playback authorization expired. Reopen the file in Paseo.",
    diagnosticsRate: "Too many diagnostic requests.",
    changedFile: "File changed or was deleted. Reopen the file in Paseo.",
    connectionLimit: "Too many playback connections. Try again shortly.",
    prepareFailed:
      "Could not prepare this media file. Check the file and server configuration.",
    ffmpegMissing:
      "ffmpeg / ffprobe not found on the daemon machine. Install them or set ffmpegPath / ffprobePath.",
    portInUse:
      "The configured media port is already in use. Change port in streaming-video.json.",
    configInvalid: "streaming-video.json is not valid JSON.",
    gatewayConfig:
      "Gateway needs a self-hosted relay (or gateway.host) and a Paseo server ID. Showing a local-only link.",
    gatewayCert:
      "Gateway certificate missing. See plugin logs for the key to sign. Showing a local-only link.",
    tunnelDown:
      "Remote tunnel is offline. This link only works on the daemon machine.",
    localOnly:
      "This link opens only on the daemon computer. For a phone, set \"lan\": true, publicBaseUrl, or gateway in streaming-video.json (see the README quick start).",
    openLan: "Play on same Wi-Fi (direct)",
    lanHint: "Direct link: faster, works only when the phone is on the same network.",
  },
  zh: {
    panelTitle: "流式媒体",
    hint: "在浏览器流式播放，可拖动进度，无需下载完整文件。",
    preparing: "正在准备浏览器播放…",
    retrying: "正在重试…",
    retry: "重试",
    open: "在浏览器播放",
    copy: "复制播放链接",
    copied: "已复制链接",
    copyFailed: "复制失败",
    openFailed: "请复制链接，用浏览器打开。",
    pageTitle: "Paseo 流式媒体",
    checking: "正在验证播放链接…",
    playing: "正在播放",
    paused: "已暂停",
    ended: "播放结束",
    buffering: "正在缓冲…",
    seeked: "进度已更新",
    ready: "点击播放，可拖动进度按需加载。",
    videoFailed:
      "媒体加载失败。请从 Paseo 重新打开文件获取新链接，或检查浏览器编码支持。",
    language: "语言",
    allowedRoots: "请配置允许的媒体目录。",
    serviceError: "媒体服务错误",
    grantLimit: "播放链接数量已达上限，请稍后重试。",
    outsideRoots: "媒体不在允许目录内。",
    mp4Only: "支持 MP4、MP3、WAV、M4A、AAC、FLAC、OGG 和 OPUS。",
    regularFile: "需要常规媒体文件。",
    assetLimit: "媒体登记数量已达上限，请重新加载插件。",
    unsupportedCodec: "请使用 H.264 / yuv420p + AAC 的 MP4，或 MP3、PCM WAV、AAC（M4A/ADTS）、FLAC、Vorbis/Opus OGG 音频。",
    cacheSize: "视频超过缓存容量，请先转为 faststart MP4。",
    cacheFull: "缓存空间不足，请清理未使用缓存后重试。",
    sourceChanged: "文件准备时发生变化，请重试。",
    originMismatch: "来源不匹配。",
    requestTooLarge: "请求过大。",
    invalidRequest: "无效请求",
    expiredLink: "链接已过期或已使用，请从 Paseo 重新打开文件获取新链接。",
    notFound: "未找到",
    expiredSession: "播放授权失效，请从 Paseo 重新打开文件。",
    diagnosticsRate: "诊断请求过快。",
    changedFile: "文件已改变或删除，请从 Paseo 重新打开文件。",
    connectionLimit: "播放连接过多，请稍后重试。",
    prepareFailed: "无法准备媒体文件，请检查文件和服务器配置。",
    ffmpegMissing:
      "daemon 所在机器上找不到 ffmpeg / ffprobe，请安装或设置 ffmpegPath / ffprobePath。",
    portInUse: "配置的媒体端口已被占用，请修改 streaming-video.json 中的 port。",
    configInvalid: "streaming-video.json 不是有效的 JSON。",
    gatewayConfig:
      "网关需要自建中继（或 gateway.host）和 Paseo 服务器 ID，当前仅提供本机链接。",
    gatewayCert: "缺少网关证书，请在插件日志中查看待签名的公钥。当前仅提供本机链接。",
    tunnelDown: "远程隧道离线，此链接只能在 daemon 所在电脑上打开。",
    localOnly:
      "此链接只能在 daemon 所在电脑上打开。要在手机上播放，请在 streaming-video.json 中设置 \"lan\": true、publicBaseUrl 或 gateway（见 README 快速开始）。",
    openLan: "同一 Wi-Fi 直连播放",
    lanHint: "直连链接更快，但仅在手机与电脑处于同一网络时可用。",
  },
};
export function languageFor(locale = "en") {
  return /^zh(?:[-_,;]|$)/i.test(locale) ? "zh" : "en";
}
export function translate(locale, key) {
  return messages[languageFor(locale)][key] || messages.en.serviceError;
}
