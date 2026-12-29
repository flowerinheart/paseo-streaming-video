/// <reference lib="dom" />

// Electron only grants fullscreen to the top-level Paseo frame. Keep the
// original iframe mounted so the one-use grant and currentTime survive.
export function inlinePlayer(
  url: string,
  title: string,
  video: boolean,
  zh: boolean,
) {
  const container = document.createElement("div");
  container.style.cssText =
    "position:relative;width:100%;overflow:hidden;border-radius:8px;" +
    (video
      ? "aspect-ratio:16/9;max-height:48vh;background:black"
      : "height:76px");
  const frame = document.createElement("iframe");
  frame.title = title;
  frame.allow = "autoplay";
  frame.style.cssText = "display:block;width:100%;height:100%;border:0";
  frame.src = url + "&inline=1";
  container.append(frame);
  if (!video) return container;
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.style.cssText =
    "position:absolute;top:10px;right:10px;background:rgba(0,0,0,.78);color:white;border:1px solid #ffffff55;border-radius:7px;cursor:pointer;padding:7px 10px;font:500 13px system-ui";
  const update = () => {
    const full = document.fullscreenElement === container;
    container.style.maxHeight = full ? "none" : "48vh";
    container.style.borderRadius = full ? "0" : "8px";
    toggle.textContent = full
      ? zh
        ? "退出全屏"
        : "Exit fullscreen"
      : zh
        ? "⛶ 全屏"
        : "⛶ Fullscreen";
  };
  container.addEventListener("fullscreenchange", update);
  update();
  toggle.onclick = async (event) => {
    event.stopPropagation();
    try {
      if (document.fullscreenElement === container)
        await document.exitFullscreen();
      else await container.requestFullscreen();
    } catch {
      toggle.textContent = zh
        ? "无法全屏，请在浏览器播放"
        : "Fullscreen unavailable · Play in browser";
    }
  };
  container.append(toggle);
  return container;
}
