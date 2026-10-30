import { promises as fs, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export const HOSTED_RELAY = "relay.paseo.sh:443";
export const DEFAULT_PORT = 9780;

export function paseoHome(env = process.env) {
  return env.PASEO_HOME || path.join(os.homedir(), ".paseo");
}

async function readJson(file) {
  let text;
  try {
    text = await fs.readFile(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    const error = new Error(`Invalid JSON in ${file}`);
    error.code = "configInvalid";
    throw error;
  }
}

function flag(value, fallback) {
  if (value === undefined || value === "") return fallback;
  if (typeof value === "boolean") return value;
  return !/^(0|false|no|off)$/i.test(String(value));
}

function defaultSsh(env) {
  if (process.platform !== "win32") return "ssh";
  const root = env.SystemRoot || env.windir || "C:\\Windows";
  const builtin = path.join(root, "System32", "OpenSSH", "ssh.exe");
  return existsSync(builtin) ? builtin : "ssh";
}

/**
 * Origin that serves `/video/` for remote browsers, following Paseo's own
 * relay resolution (env overrides config.json). The hosted relay cannot
 * serve plugin media, so it yields null.
 */
export function relayBaseUrl(paseoConfig, env = process.env) {
  const relay = paseoConfig?.daemon?.relay ?? {};
  if (!flag(env.PASEO_RELAY_ENABLED, relay.enabled ?? true)) return null;
  const endpoint = env.PASEO_RELAY_ENDPOINT || relay.endpoint || HOSTED_RELAY;
  const publicEndpoint =
    env.PASEO_RELAY_PUBLIC_ENDPOINT || relay.publicEndpoint || endpoint;
  if (publicEndpoint === HOSTED_RELAY) return null;
  const useTls = flag(
    env.PASEO_RELAY_USE_TLS,
    relay.useTls ?? endpoint === HOSTED_RELAY,
  );
  const publicUseTls = flag(
    env.PASEO_RELAY_PUBLIC_USE_TLS,
    relay.publicUseTls ?? useTls,
  );
  try {
    return new URL(`${publicUseTls ? "https" : "http"}://${publicEndpoint}`)
      .origin;
  } catch {
    return null;
  }
}

export async function readServerId(home) {
  try {
    const id = (await fs.readFile(path.join(home, "server-id"), "utf8")).trim();
    return /^srv_[A-Za-z0-9_-]{4,64}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export async function loadConfig(env = process.env) {
  const home = paseoHome(env);
  const file = (await readJson(path.join(home, "streaming-video.json"))) ?? {};
  const sshPath = file.gateway?.sshPath || file.tunnel?.sshPath || defaultSsh(env);
  let gateway = null;
  if (file.gateway) {
    const paseo = await readJson(path.join(home, "config.json")).catch(
      () => null,
    );
    const origin =
      file.gateway.origin?.replace(/\/+$/, "") || relayBaseUrl(paseo, env);
    const host = file.gateway.host || (origin && new URL(origin).hostname);
    const serverId = await readServerId(home);
    const dir = path.join(home, "streaming-video");
    gateway = {
      user: "paseo-gw",
      port: 22,
      socketDir: "/run/paseo-gw",
      ...file.gateway,
      host,
      serverId,
      sshPath,
      keyFile: file.gateway.keyFile || path.join(dir, "gateway_ed25519"),
      knownHosts: path.join(dir, "known_hosts"),
      // "relay" = the SSH-over-WebSocket bridge at wss://<relay>/ssh
      proxy:
        file.gateway.proxy === "relay"
          ? host && `wss://${host}/ssh`
          : file.gateway.proxy || null,
      publicBaseUrl: origin && serverId ? `${origin}/v/${serverId}` : null,
    };
  }
  const tunnel =
    !gateway && file.tunnel?.host
      ? { remotePort: 18080, ...file.tunnel, sshPath }
      : null;
  return {
    home,
    port: file.port,
    lan: flag(file.lan, false),
    publicBaseUrl: file.publicBaseUrl?.replace(/\/+$/, "") || null,
    publicPath: file.publicPath
      ? "/" + file.publicPath.replace(/^\/+|\/+$/g, "")
      : "",
    localBaseUrl: file.localBaseUrl?.replace(/\/+$/, "") || null,
    allowedRoots: file.allowedRoots?.length
      ? file.allowedRoots
      : [os.homedir()],
    cacheDir: file.cacheDir || path.join(home, "streaming-video-cache"),
    cacheBudget: file.cacheBudget || 2 * 1024 ** 3,
    ffmpegPath: file.ffmpegPath || env.FFMPEG_PATH || "ffmpeg",
    ffprobePath: file.ffprobePath || env.FFPROBE_PATH || "ffprobe",
    diagnosticsPath: file.diagnosticsPath,
    gateway,
    tunnel,
  };
}

/**
 * Re-read on every request so relay changes apply without a plugin reload.
 * The relay origin is only used when something routes `/video/` to this
 * daemon (the built-in tunnel, or an explicit "relay"); otherwise links stay
 * on loopback and work for a browser on the daemon machine.
 */
export async function resolvePublicBaseUrl(config, env = process.env) {
  if (config.publicBaseUrl && config.publicBaseUrl !== "relay")
    return config.publicBaseUrl;
  if (config.publicBaseUrl !== "relay" && !config.tunnel) return null;
  const paseo = await readJson(path.join(config.home, "config.json")).catch(
    () => null,
  );
  const origin = relayBaseUrl(paseo, env);
  return origin && origin + config.publicPath;
}
