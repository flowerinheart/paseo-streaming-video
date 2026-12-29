import http from "node:http";
import { promises as fs, constants, createReadStream } from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { pipeline } from "node:stream/promises";
import { languageFor, translate } from "../shared/i18n.mjs";
import { HTML, JS } from "./player-assets.mjs";
import { mediaFormats } from "../shared/media-formats.mjs";
const run = promisify(execFile),
  token = () => crypto.randomBytes(24).toString("base64url");
const identity = (s) => `${s.dev}:${s.ino}:${s.size}:${s.mtimeNs}:${s.ctimeNs}`;
export function range(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header || "");
  if (!m || (!m[1] && !m[2])) return null;
  let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])),
    end = m[1] ? (m[2] ? Number(m[2]) : size - 1) : size - 1;
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start >= size ||
    end < start ||
    (!m[1] && Number(m[2]) === 0)
  )
    return false;
  return { start, end: Math.min(end, size - 1) };
}
async function faststart(file) {
  const h = await fs.open(file, "r");
  try {
    let pos = 0;
    const size = (await h.stat()).size;
    while (pos + 8 <= size) {
      const b = Buffer.alloc(16);
      await h.read(b, 0, Math.min(16, size - pos), pos);
      let n = b.readUInt32BE(0);
      const type = b.toString("ascii", 4, 8);
      if (n === 1) n = Number(b.readBigUInt64BE(8));
      if (type === "moov") return true;
      if (type === "mdat") return false;
      if (n < 8) break;
      pos += n;
    }
    return false;
  } finally {
    await h.close();
  }
}
/** First private IPv4 (RFC 1918), so links never point at a VPN or public address. */
export function lanAddress(interfaces = os.networkInterfaces()) {
  for (const list of Object.values(interfaces))
    for (const a of list ?? [])
      if (
        a.family === "IPv4" &&
        !a.internal &&
        /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)
      )
        return a.address;
  return null;
}
class MediaError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
export class MediaService {
  constructor(config) {
    this.config = config;
    this.assets = new Map();
    this.grants = new Map();
    this.sessions = new Map();
    this.queue = Promise.resolve();
    this.active = 0;
    this.streams = new Set();
    this.diagnosticBytes = 0;
  }
  log(event, data) {
    if (!this.config.diagnosticsPath) return;
    const line =
      JSON.stringify({ ...data, time: new Date().toISOString(), event }) + "\n";
    // Bounded temporary diagnostics; never record grants, cookies or source paths.
    if (this.diagnosticBytes + line.length > 10 * 1024 ** 2) return;
    this.diagnosticBytes += line.length;
    fs.appendFile(this.config.diagnosticsPath, line, { mode: 0o600 }).catch(
      () => {},
    );
  }
  async start() {
    if (!this.config.allowedRoots?.length) throw new MediaError("allowedRoots");
    if (this.config.diagnosticsPath) {
      this.diagnosticBytes = (
        await fs.stat(this.config.diagnosticsPath).catch(() => ({ size: 0 }))
      ).size;
    }
    this.roots = (
      await Promise.all(
        this.config.allowedRoots.map((r) => fs.realpath(r).catch(() => null)),
      )
    ).filter(Boolean);
    if (!this.roots.length) throw new MediaError("allowedRoots");
    await fs.mkdir(this.config.cacheDir, { recursive: true, mode: 0o700 });
    this.server = http.createServer((q, s) =>
      this.request(q, s).catch(() => {
        if (!s.headersSent) this.error(s, 500, "serviceError");
        else s.destroy();
      }),
    );
    const listen = (port) =>
      new Promise((ok, no) => {
        this.server.once("error", no);
        this.server.listen(port, this.config.lan ? "0.0.0.0" : "127.0.0.1", () => {
          this.server.off("error", no);
          ok();
        });
      });
    try {
      await listen(this.config.port ?? this.config.defaultPort ?? 9780);
    } catch (error) {
      // Only an unconfigured default port may move; a tunnel or proxy may depend on an explicit one.
      if (error.code !== "EADDRINUSE" || this.config.port !== undefined)
        throw new MediaError("portInUse");
      await listen(0);
    }
    this.port = this.server.address().port;
    this.localBaseUrl =
      this.config.localBaseUrl || `http://127.0.0.1:${this.port}`;
    const lanIp = this.config.lan && lanAddress();
    this.lanBaseUrl = lanIp ? `http://${lanIp}:${this.port}` : null;
    return this;
  }
  baseUrl() {
    return this.config.publicBaseUrl || this.localBaseUrl;
  }
  async tool(name, args, options) {
    try {
      return await run(this.config[`${name}Path`] || name, args, {
        windowsHide: true,
        ...options,
      });
    } catch (error) {
      if (error.code === "ENOENT") throw new MediaError("ffmpegMissing");
      throw error;
    }
  }
  json(s, status, data) {
    s.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    s.end(JSON.stringify(data));
  }
  error(s, status, code) {
    this.json(s, status, {
      errorCode: code,
      error: translate(s.language || "en", code),
    });
  }
  prune() {
    const now = Date.now();
    for (const map of [this.grants, this.sessions])
      for (const [k, v] of map) if (v.expires < now) map.delete(k);
  }
  async prepare(input, language = "en") {
    const operation = this.queue.then(() => this.prepareOne(input));
    this.queue = operation.catch(() => {});
    return operation.catch((error) => {
      throw new Error(
        translate(
          language,
          error instanceof MediaError ? error.code : "prepareFailed",
        ),
      );
    });
  }
  async prepareOne(input) {
    this.prune();
    if (this.grants.size >= 256 || this.sessions.size >= 256)
      throw new MediaError("grantLimit");
    const file = await fs.realpath(input);
    if (
      !this.roots.some((r) => {
        const p = path.relative(r, file);
        return (
          p !== ".." && !p.startsWith(`..${path.sep}`) && !path.isAbsolute(p)
        );
      })
    )
      throw new MediaError("outsideRoots");
    const ext = path.extname(file).toLowerCase();
    const format = mediaFormats[ext];
    if (!format) throw new MediaError("mp4Only");
    const source = await fs.stat(file, { bigint: true });
    if (!source.isFile()) throw new MediaError("regularFile");
    const snapshot = identity(source);
    let a = [...this.assets.values()].find(
      (a) => a.source === file && a.snapshot === snapshot,
    );
    if (!a) {
      if (this.assets.size >= 64) throw new MediaError("assetLimit");
      const { stdout } = await this.tool(
        "ffprobe",
        ["-v", "error", "-show_streams", "-show_format", "-of", "json", file],
        { maxBuffer: 1024 * 1024, timeout: 30000 },
      );
      const meta = JSON.parse(stdout),
        kind = format.kind;
      let v = null,
        served = file;
      if (kind === "audio") {
        const tracks = meta.streams.filter((s) => s.codec_type === "audio");
        if (
          tracks.length !== 1 ||
          !format.codecs.includes(tracks[0].codec_name) ||
          meta.streams.some((s) => s.codec_type === "video" && !s.disposition?.attached_pic)
        )
          throw new MediaError("unsupportedCodec");
      } else {
        v = meta.streams.find((s) => s.codec_type === "video");
        const audio = meta.streams.filter((s) => s.codec_type === "audio");
        if (
          v?.codec_name !== "h264" ||
          v.pix_fmt !== "yuv420p" ||
          audio.some((s) => s.codec_name !== "aac")
        )
          throw new MediaError("unsupportedCodec");
      }
      if (kind === "video" && !(await faststart(file))) {
        const budget = this.config.cacheBudget || 2 * 1024 ** 3;
        if (Number(source.size) > budget) throw new MediaError("cacheSize");
        const key = crypto
          .createHash("sha256")
          .update(file + snapshot + "faststart-v1")
          .digest("hex");
        served = path.join(this.config.cacheDir, key + ".mp4");
        try {
          await fs.access(served);
        } catch {
          const entries = await fs.readdir(this.config.cacheDir);
          let used = 0;
          for (const e of entries)
            used += (await fs.stat(path.join(this.config.cacheDir, e))).size;
          if (used + Number(source.size) > budget)
            throw new MediaError("cacheFull");
          const temp = served + ".tmp.mp4";
          try {
            await this.tool(
              "ffmpeg",
              [
                "-v",
                "error",
                "-nostdin",
                "-y",
                "-i",
                file,
                "-map",
                "0:v:0",
                "-map",
                "0:a?",
                "-c",
                "copy",
                "-movflags",
                "+faststart",
                temp,
              ],
              { timeout: 300000, maxBuffer: 1024 * 1024 },
            );
            await fs.rename(temp, served);
          } finally {
            await fs.rm(temp, { force: true });
          }
        }
      }
      if (identity(await fs.stat(file, { bigint: true })) !== snapshot)
        throw new MediaError("sourceChanged");
      const stat = await fs.stat(served, { bigint: true });
      a = {
        id: token(),
        source: file,
        snapshot,
        file: served,
        servedSnapshot: identity(stat),
        size: Number(stat.size),
        name: path.basename(file),
        duration: Number(meta.format.duration),
        kind,
        contentType: format.contentType,
        etag: `"${token()}"`,
      };
      this.assets.set(a.id, a);
      this.log("asset", {
        asset: a.id,
        name: a.name,
        size: a.size,
        duration: a.duration,
        bitrate: Math.round((a.size * 8) / a.duration),
        width: v?.width,
        height: v?.height,
        fps: v?.avg_frame_rate,
        codec: v?.codec_name || meta.streams.find((s) => s.codec_type === "audio")?.codec_name,
        profile: v?.profile,
        kind,
      });
    }
    const grant = token();
    this.grants.set(grant, { id: a.id, expires: Date.now() + 300000 });
    return {
      name: a.name,
      url: `${this.baseUrl()}/video/watch/${a.id}#grant=${grant}`,
      lanUrl: this.lanBaseUrl
        ? `${this.lanBaseUrl}/video/watch/${a.id}#grant=${grant}`
        : undefined,
      duration: a.duration,
      size: a.size,
    };
  }
  async request(q, s) {
    s.setHeader("Referrer-Policy", "no-referrer");
    s.setHeader("X-Content-Type-Options", "nosniff");
    s.setHeader("Cache-Control", "no-store");
    this.prune();
    s.language = languageFor(q.headers["accept-language"] || "en");
    const url = new URL(q.url, "http://localhost");
    const requestId = crypto.randomUUID();
    const started = performance.now();
    s.on("close", () =>
      this.log("http", {
        request: requestId,
        route: url.pathname,
        method: q.method,
        status: s.statusCode,
        ms: Math.round(performance.now() - started),
        completed: s.writableFinished,
        range: String(q.headers.range || "").slice(0, 100),
        agent: String(q.headers["user-agent"] || "").slice(0, 300),
      }),
    );
    if (
      q.method === "GET" &&
      /^\/video\/watch\/[A-Za-z0-9_-]+$/.test(url.pathname)
    ) {
      s.setHeader("Content-Type", "text/html; charset=utf-8");
      s.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; media-src 'self'; connect-src 'self'; base-uri 'none'",
      );
      s.end(HTML);
      return;
    }
    if (q.method === "GET" && url.pathname === "/video/player.js") {
      s.setHeader("Content-Type", "text/javascript");
      s.end(JS);
      return;
    }
    if (q.method === "POST" && url.pathname === "/video/session") {
      if (
        q.headers.origin &&
        ![this.config.publicBaseUrl, this.localBaseUrl, this.lanBaseUrl]
          .filter(Boolean)
          .map((u) => new URL(u).origin)
          .includes(q.headers.origin)
      ) {
        this.error(s, 403, "originMismatch");
        return;
      }
      let body = "";
      for await (const chunk of q) {
        body += chunk;
        if (body.length > 4096) {
          this.error(s, 413, "requestTooLarge");
          return;
        }
      }
      let data;
      try {
        data = JSON.parse(body);
      } catch {
        this.error(s, 400, "invalidRequest");
        return;
      }
      s.language = languageFor(data.language || s.language);
      const g = this.grants.get(data.grant),
        a = this.assets.get(data.id);
      if (!g || g.id !== data.id || !a) {
        this.error(s, 403, "expiredLink");
        return;
      }
      this.grants.delete(data.grant);
      const key = token();
      this.sessions.set(key, {
        id: a.id,
        expires: Date.now() + 3600000,
        language: s.language,
      });
      // No Path: the browser scopes it to this request's directory, which
      // includes any reverse-proxy prefix the origin cannot see.
      const secure = (q.headers.origin || this.baseUrl()).startsWith("https:");
      const policy = data.inline === true && secure ? "None; Partitioned" : "Strict";
      s.setHeader(
        "Set-Cookie",
        `paseo_video_${a.id}=${key}; HttpOnly; SameSite=${policy}; Max-Age=3600${secure ? "; Secure" : ""}`,
      );
      this.json(s, 200, {
        name: a.name,
        duration: a.duration,
        size: a.size,
        kind: a.kind || "video",
        media: `../assets/${a.id}`,
      });
      return;
    }
    const m = /^\/video\/assets\/([A-Za-z0-9_-]+)(\/events)?$/.exec(
      url.pathname,
    );
    if (
      !m ||
      !(m[2] ? q.method === "POST" : ["GET", "HEAD"].includes(q.method))
    ) {
      this.error(s, 404, "notFound");
      return;
    }
    const name = `paseo_video_${m[1]}=`,
      a = this.assets.get(m[1]),
      cookies = (q.headers.cookie || "")
        .split(";")
        .map((x) => x.trim())
        .filter((x) => x.startsWith(name))
        .map((x) => x.slice(name.length));
    if (!a || !cookies.some((k) => this.sessions.get(k)?.id === a.id)) {
      this.error(s, 403, "expiredSession");
      return;
    }
    if (m[2]) {
      let body = "";
      for await (const chunk of q) {
        body += chunk;
        if (body.length > 4096) {
          this.error(s, 413, "requestTooLarge");
          return;
        }
      }
      let data;
      try {
        data = JSON.parse(body);
      } catch {
        this.error(s, 400, "invalidRequest");
        return;
      }
      const key = cookies.find((k) => this.sessions.get(k)?.id === a.id);
      const session = this.sessions.get(key);
      if (session.lastEvent && Date.now() - session.lastEvent < 500) {
        this.error(s, 429, "diagnosticsRate");
        return;
      }
      session.lastEvent = Date.now();
      const safe = {};
      if (Number.isFinite(data.time)) safe.position = data.time;
      for (const field of [
        "duration",
        "bufferedAhead",
        "readyState",
        "networkState",
        "stalls",
        "droppedFrames",
        "totalFrames",
        "elapsed",
        "firstFrameMs",
        "networkEstimateMbps",
        "rtt",
      ])
        if (Number.isFinite(data[field])) safe[field] = data[field];
      for (const field of ["kind", "visibility", "error", "browser"])
        if (typeof data[field] === "string")
          safe[field] = data[field].slice(0, 300);
      this.log("player", {
        asset: a.id,
        ...safe,
        agent: String(q.headers["user-agent"] || "").slice(0, 300),
      });
      s.writeHead(204);
      s.end();
      return;
    }
    let h;
    try {
      if (
        (await fs.realpath(a.source)) !== a.source ||
        identity(await fs.stat(a.source, { bigint: true })) !== a.snapshot
      )
        throw Error("changed");
      h = await fs.open(a.file, constants.O_RDONLY | constants.O_NOFOLLOW);
      if (identity(await h.stat({ bigint: true })) !== a.servedSnapshot)
        throw Error("changed");
    } catch {
      await h?.close();
      this.assets.delete(a.id);
      this.error(s, 410, "changedFile");
      return;
    }
    let r =
      q.headers["if-range"] && q.headers["if-range"] !== a.etag
        ? null
        : range(q.headers.range, a.size);
    const headers = {
      "Content-Type": a.contentType || "video/mp4",
      "Accept-Ranges": "bytes",
      ETag: a.etag,
      "Cache-Control": "private, no-store",
    };
    if (r === false) {
      await h.close();
      s.writeHead(416, { ...headers, "Content-Range": `bytes */${a.size}` });
      s.end();
      return;
    }
    if (q.method === "GET" && this.active >= 4) {
      await h.close();
      s.setHeader("Retry-After", "2");
      this.error(s, 429, "connectionLimit");
      return;
    }
    const start = r?.start || 0,
      end = r?.end ?? a.size - 1;
    headers["Content-Length"] = end - start + 1;
    if (r) headers["Content-Range"] = `bytes ${start}-${end}/${a.size}`;
    s.writeHead(r ? 206 : 200, headers);
    if (q.method === "HEAD") {
      await h.close();
      s.end();
      return;
    }
    this.active++;
    const stream = h.createReadStream({
      start,
      end,
      highWaterMark: 65536,
      autoClose: true,
    });
    this.streams.add(stream);
    let failure;
    this.log("stream_start", {
      request: requestId,
      asset: a.id,
      start,
      end,
      active: this.active,
    });
    try {
      await pipeline(stream, s);
    } catch (error) {
      failure = error.code || error.name;
    } finally {
      this.log("stream_end", {
        request: requestId,
        asset: a.id,
        start,
        end,
        bytesRead: stream.bytesRead,
        ms: Math.round(performance.now() - started),
        completed: s.writableFinished,
        failure: failure || null,
        active: this.active,
      });
      stream.destroy();
      this.streams.delete(stream);
      this.active--;
    }
  }
  close() {
    for (const s of this.streams) s.destroy();
    this.server?.closeAllConnections();
    this.server?.close();
    this.grants.clear();
    this.sessions.clear();
  }
}
