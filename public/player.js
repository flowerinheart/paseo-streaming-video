// Translation resources are embedded by scripts/embed-player.mjs.
const languageSelect = document.getElementById("language");
let language = languageFor(navigator.language || "en");
try {
  language = languageFor(
    localStorage.getItem("paseo-video-language") || navigator.language,
  );
} catch {}
let statusKey = "checking",
  fileName = null;
function renderLanguage() {
  document.documentElement.lang = language;
  document.title = translate(language, "pageTitle");
  document.getElementById("name").textContent =
    fileName || translate(language, "pageTitle");
  document.getElementById("language-label").textContent = translate(
    language,
    "language",
  );
  languageSelect.setAttribute("aria-label", translate(language, "language"));
  languageSelect.value = language;
  document.getElementById("status").textContent = translate(
    language,
    statusKey,
  );
}
function setStatus(key) {
  document.getElementById("status").classList.toggle("error",
    !["checking","ready","playing","paused","ended","buffering","seeked"].includes(key));
  statusKey = key;
  renderLanguage();
}
languageSelect.addEventListener("change", () => {
  language = languageFor(languageSelect.value);
  try {
    localStorage.setItem("paseo-video-language", language);
  } catch {}
  renderLanguage();
});
renderLanguage();
const video = document.getElementById("video"),
  audio = document.getElementById("audio");
let media = video;
window.playbackMetrics = { opened: performance.now(), stalls: 0, seeks: [] };
const metrics = window.playbackMetrics;
for (const target of [video, audio]) {
  target.addEventListener("playing", () => {
    setStatus("playing");
    if (!metrics.firstFrame && target === video && video.requestVideoFrameCallback)
      video.requestVideoFrameCallback(() => {
        metrics.firstFrame = performance.now();
      });
  });
  target.addEventListener("pause", () => setStatus(target.ended ? "ended" : "paused"));
  target.addEventListener("ended", () => setStatus("ended"));
  target.addEventListener("play", () => { metrics.firstPlay ??= performance.now(); });
  target.addEventListener("waiting", () => { metrics.stalls++; setStatus("buffering"); });
  target.addEventListener("seeking", () => { metrics.seekStart = performance.now(); });
  target.addEventListener("seeked", () => {
    metrics.seeks.push({ time: target.currentTime, ms: performance.now() - metrics.seekStart });
    setStatus("seeked");
  });
  target.addEventListener("error", () => setStatus("videoFailed"));
}
(async () => {
  const grant = new URLSearchParams(location.hash.slice(1)).get("grant");
  const inline = new URLSearchParams(location.hash.slice(1)).get("inline") === "1";
  if (inline) {
    document.body.className = "inline";
    video.setAttribute("controlslist", "nofullscreen");
  }
  history.replaceState(null, "", location.pathname);
  try {
    // Relative URLs keep a reverse-proxy path prefix (e.g. /host-a/video/...).
    const res = await fetch("../session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: location.pathname.split("/").pop(),
        grant, inline,
        language,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus(messages.en[data.errorCode] ? data.errorCode : "serviceError");
      return;
    }
    fileName = data.name;
    media = data.kind === "audio" ? audio : video;
    video.hidden = media !== video;
    audio.hidden = media !== audio;
    media.src = data.media;
    metrics.authorized = performance.now();
    setStatus("ready");
    if (inline) media.play().catch(() => {});
  } catch (e) {
    setStatus("serviceError");
  }
})();

// Temporary, session-authorized diagnostics. Never transmit grants or full URLs.
let diagnosticMedia = null,
  diagnosticTimer = null,
  lastDiagnostic = 0;
function reportPlayback(kind) {
  if (!diagnosticMedia || performance.now() - lastDiagnostic < 600) return;
  lastDiagnostic = performance.now();
  let bufferedAhead = 0;
  for (let i = 0; i < media.buffered.length; i++) {
    if (
      media.buffered.start(i) <= media.currentTime &&
      media.buffered.end(i) >= media.currentTime
    )
      bufferedAhead = media.buffered.end(i) - media.currentTime;
  }
  const quality = media.getVideoPlaybackQuality?.();
  const body = {
    kind,
    time: media.currentTime,
    duration: media.duration,
    bufferedAhead,
    readyState: media.readyState,
    networkState: media.networkState,
    stalls: metrics.stalls,
    droppedFrames: quality?.droppedVideoFrames || 0,
    totalFrames: quality?.totalVideoFrames || 0,
    elapsed: performance.now() - metrics.opened,
    firstFrameMs:
      metrics.firstFrame && metrics.firstPlay
        ? metrics.firstFrame - metrics.firstPlay
        : undefined,
    visibility: document.visibilityState,
    error: media.error ? `${media.error.code}: ${media.error.message}` : "",
    browser: navigator.userAgent,
    networkEstimateMbps: navigator.connection?.downlink,
    rtt: navigator.connection?.rtt,
  };
  fetch(diagnosticMedia + "/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {});
}
for (const target of [video, audio]) {
  target.addEventListener("loadedmetadata", () => {
    diagnosticMedia = target.currentSrc || target.src;
    reportPlayback("metadata");
    clearInterval(diagnosticTimer);
    diagnosticTimer = setInterval(() => {
      if (!media.paused && !media.ended) reportPlayback("sample");
    }, 5000);
  });
  for (const event of ["playing", "waiting", "stalled", "pause", "seeked", "error"])
    target.addEventListener(event, () => reportPlayback(event));
}
window.addEventListener("pagehide", () => {
  reportPlayback("pagehide");
  clearInterval(diagnosticTimer);
});
