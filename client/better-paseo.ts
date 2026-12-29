/// <reference lib="dom" />
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { prepareVideo } from "../shared/video";
import {
  extractMediaPaths,
  mediaDisplayName,
  resolveMediaPath,
} from "../shared/chat-media.mjs";
import { languageFor, messages } from "../shared/i18n.mjs";
import { inlinePlayer } from "./inline-player";
import { openExternal } from "./web";

// Better Paseo consumes assistant messages before later timeline transformers.
// Paseo 0.20 encodes history row IDs as JSON. Match Better Paseo markup instead.
const selector =
  '[data-bcroot] [data-bctlkind="assistant_message"][data-bctlagent]';
export function attachBetterPaseo(client: PluginClientContext) {
  if (typeof document === "undefined") return () => {};
  const language = languageFor(client.i18n.locale);
  const zh = language === "zh";
  const t = messages[language];
  const cards = new Map<Element, HTMLElement>();
  let disposed = false;
  const workspaces = new Map<string, Promise<string | null>>();
  function workspace(agentId: string) {
    let pending = workspaces.get(agentId);
    if (!pending) {
      const agent = client.paseo.agents.ref(agentId);
      pending = agent
        .refresh()
        .then((result) => (result ? agent.cwd : null))
        .catch(() => {
          workspaces.delete(agentId);
          return null;
        });
      workspaces.set(agentId, pending);
    }
    return pending;
  }
  function card(path: string, cwd: string) {
    const video = /\.mp4$/i.test(path);
    const box = document.createElement("div");
    box.style.cssText =
      "margin:10px 0 4px;scroll-margin-bottom:108px;padding:12px;border:1px solid #8994a64d;border-radius:12px;background:#8994a60c;font:13px system-ui;min-width:0";
    const bar = document.createElement("div");
    bar.style.cssText =
      "display:flex;gap:10px;align-items:center;flex-wrap:wrap";
    const name = document.createElement("strong");
    name.textContent = mediaDisplayName(path);
    name.title = path;
    name.style.cssText =
      "flex:1 1 160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:550";
    bar.append(name);
    const status = document.createElement("div");
    status.style.cssText = "overflow-wrap:anywhere;line-height:1.6";
    box.append(bar, status);
    let frame: HTMLDivElement | undefined;
    const label = zh ? "▶ 原地播放" : "▶ Play inline";
    for (const action of ["play", "open", "copy"]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent =
        action === "play" ? label : action === "open" ? t.open : t.copy;
      button.style.cssText =
        "cursor:pointer;font:inherit;border:0;border-radius:7px;padding:7px 10px;" +
        (action === "play"
          ? "background:#176453;color:white"
          : "background:#8994a61c;color:inherit");
      bar.append(button);
      button.onclick = async (event) => {
        event.stopPropagation();
        if (action === "play" && frame) {
          frame.remove();
          frame = undefined;
          button.textContent = label;
          return;
        }
        button.disabled = true;
        status.textContent = "…";
        try {
          const result = await client.rpc(prepareVideo, {
            path: resolveMediaPath(path, cwd),
            language,
          });
          if (!box.isConnected) return;
          status.textContent = "";
          if (action === "copy") {
            await navigator.clipboard.writeText(result.url);
            status.textContent = t.copied;
          } else if (action === "open") await openExternal(result.url);
          else {
            frame = inlinePlayer(result.url, name.textContent!, video, zh);
            frame.style.marginTop = "12px";
            box.append(frame);
            requestAnimationFrame(() =>
              box.scrollIntoView({ block: "nearest" }),
            );
            button.textContent = zh ? "收起" : "Collapse";
          }
        } catch (error) {
          status.textContent =
            error instanceof Error ? error.message : String(error);
        } finally {
          button.disabled = false;
        }
      };
    }
    return box;
  }
  async function update(el: Element) {
    const agent = el.getAttribute("data-bctlagent")!;
    const paths = extractMediaPaths(
      Array.from(
        el.querySelectorAll("[data-bcblock]"),
        (b) => b.textContent,
      ).join("\n"),
    );
    if (!paths.length) {
      cards.get(el)?.remove();
      cards.delete(el);
      return;
    }
    const cwd = await workspace(agent);
    if (disposed || !cwd || !el.isConnected || !el.matches(selector)) return;
    const key = JSON.stringify([agent, paths]);
    const old = cards.get(el);
    if (old?.isConnected && old.dataset.key === key) return;
    old?.remove();
    cards.delete(el);
    const group = document.createElement("div");
    group.dataset.key = key;
    group.style.color = getComputedStyle(el.querySelector("[dir]") || el).color;
    group.append(...paths.map((p) => card(p, cwd)));
    el.after(group);
    cards.set(el, group);
  }
  const observer = new MutationObserver((records) => {
    const pending = new Set<Element>();
    for (const r of records) {
      const parent =
        r.target instanceof Element ? r.target : r.target.parentElement;
      const row = parent?.closest(selector);
      if (row) pending.add(row);
      for (const node of Array.from(r.addedNodes))
        if (node instanceof Element) {
          if (node.matches(selector)) pending.add(node);
          node.querySelectorAll(selector).forEach((el) => pending.add(el));
        }
    }
    for (const [el, group] of cards)
      if (!el.isConnected || !el.matches(selector)) {
        group.remove();
        cards.delete(el);
      }
    pending.forEach((el) => {
      if (el.isConnected) update(el);
    });
  });
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["data-bctlstreaming", "data-bctlagent"],
  });
  document.querySelectorAll(selector).forEach(update);
  return () => {
    disposed = true;
    observer.disconnect();
    cards.forEach((group) => group.remove());
    cards.clear();
  };
}
