import { mediaFormats } from "./media-formats.mjs";

const SUPPORTED_EXTS = Object.keys(mediaFormats)
  .map((ext) => ext.slice(1).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");

// Matches file:// URLs, absolute paths, or workspace-relative paths ending in a supported media extension.
const MEDIA_PATH_RE = new RegExp(
  `(?:https?:\\/\\/[^\\s)\\]"\`<>']+)|(?:file:\\/\\/\\/[^\\s)\\]"\`<>']+\\.(?:${SUPPORTED_EXTS}))|(?:(?<![\\w:/\\\\.-])(?:\\/|\\.{1,2}\\/|[A-Za-z]:[\\\\/]|[\\w.-]+\\/)[\\w./\\\\ -]*\\.(?:${SUPPORTED_EXTS}))(?=$|[\\s)\\]"\`<>',;!?。，！？])`,
  "gi",
);

const MAX_PATHS_PER_MESSAGE = 6;

function normalizeCandidate(raw) {
  let value = raw.trim();
  if (/^https?:\/\//i.test(value)) return null;
  if (/^file:\/\//i.test(value)) {
    value = value.replace(/^file:\/\//i, "");
    try {
      value = decodeURIComponent(value);
    } catch {
      // Keep raw path if percent-encoding is malformed.
    }
    // Strip leading slash on Windows file:///C:/... paths.
    if (/^\/[A-Za-z]:[/\\]/.test(value)) {
      value = value.slice(1);
    }
  }
  value = value.replace(/[.,;:!?]+$/, "");
  return value || null;
}

export function extractMediaPaths(text) {
  if (typeof text !== "string" || !text) return [];
  const seen = new Set();
  const result = [];
  for (const match of text.matchAll(MEDIA_PATH_RE)) {
    const normalized = normalizeCandidate(match[0]);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(normalized);
    if (result.length >= MAX_PATHS_PER_MESSAGE) break;
  }
  return result;
}

export function resolveMediaPath(rawPath, cwd) {
  if (!rawPath) return rawPath;
  if (rawPath.startsWith("/") || /^[A-Za-z]:[/\\]/.test(rawPath)) {
    return rawPath;
  }
  if (!cwd) return rawPath;
  const base = cwd.replace(/[/\\]+$/, "");
  const rel = rawPath.replace(/^\.\/+/, "");
  return `${base}/${rel}`;
}

export function mediaDisplayName(filePath) {
  if (!filePath) return "";
  const parts = filePath.split(/[/\\]/);
  return parts[parts.length - 1] || filePath;
}
