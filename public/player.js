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

// Temporary, session-authorized diagnostics. Never transmit grants or full URLs.
let diagnosticMedia = null, diagnosticTimer = null, lastDiagnostic = 0;
function reportPlayback(kind) {
  if (!diagnosticMedia || performance.now() - lastDiagnostic < 600) return;
  lastDiagnostic = performance.now();
  let bufferedAhead = 0;
  for (let i=0; i<video.buffered.length; i++) {
    if (video.buffered.start(i) <= video.currentTime && video.buffered.end(i) >= video.currentTime)
      bufferedAhead = video.buffered.end(i) - video.currentTime;
  }
  const quality = video.getVideoPlaybackQuality?.();
  const body = {
    kind, time:video.currentTime, duration:video.duration, bufferedAhead,
    readyState:video.readyState, networkState:video.networkState,
    stalls:metrics.stalls, droppedFrames:quality?.droppedVideoFrames||0,
    totalFrames:quality?.totalVideoFrames||0, elapsed:performance.now()-metrics.opened,
    firstFrameMs:metrics.firstFrame && metrics.firstPlay ? metrics.firstFrame-metrics.firstPlay : undefined,
    visibility:document.visibilityState, error:video.error?`${video.error.code}: ${video.error.message}`:"",
    browser:navigator.userAgent, networkEstimateMbps:navigator.connection?.downlink, rtt:navigator.connection?.rtt,
  };
  fetch(diagnosticMedia+"/events", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),keepalive:true}).catch(()=>{});
}
video.addEventListener('loadedmetadata',()=>{
 diagnosticMedia=video.getAttribute('src');reportPlayback('metadata');
 clearInterval(diagnosticTimer);diagnosticTimer=setInterval(()=>{ if (!video.paused && !video.ended) reportPlayback('sample'); },5000);
});
for (const event of ['playing','waiting','stalled','pause','seeked','error']) video.addEventListener(event,()=>reportPlayback(event));
window.addEventListener('pagehide',()=>{reportPlayback('pagehide');clearInterval(diagnosticTimer);});
