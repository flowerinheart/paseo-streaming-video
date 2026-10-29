const video = document.getElementById("video"),
  status = document.getElementById("status");
window.playbackMetrics = { opened: performance.now(), stalls: 0, seeks: [] };
const metrics = window.playbackMetrics;
video.addEventListener("playing", () => {
  status.textContent = "正在播放";
  if (!metrics.firstFrame && video.requestVideoFrameCallback)
    video.requestVideoFrameCallback(() => {
      metrics.firstFrame = performance.now();
    });
});
video.addEventListener("play", () => {
  metrics.firstPlay ??= performance.now();
});
video.addEventListener("waiting", () => {
  metrics.stalls++;
  status.textContent = "正在缓冲…";
});
video.addEventListener("seeking", () => {
  metrics.seekStart = performance.now();
});
video.addEventListener("seeked", () => {
  metrics.seeks.push({
    time: video.currentTime,
    ms: performance.now() - metrics.seekStart,
  });
  status.textContent = "进度已更新";
});
video.addEventListener("error", () => {
  status.textContent =
    "视频加载失败，链接可能已过期，或浏览器不支持此编码。请重新申请播放链接。";
});
(async () => {
  const grant = new URLSearchParams(location.hash.slice(1)).get("grant");
  history.replaceState(null, "", location.pathname);
  try {
    const res = await fetch("/video/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: location.pathname.split("/").pop(), grant }),
    });
    const data = await res.json();
    if (!res.ok) throw Error(data.error);
    document.getElementById("name").textContent = data.name;
    video.src = data.media;
    metrics.authorized = performance.now();
    status.textContent = "点击播放，可拖动进度按需加载";
  } catch (e) {
    status.textContent = e.message;
  }
})();
