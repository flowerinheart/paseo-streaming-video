# Deployment

The plugin runs the media origin on the **daemon machine**, bound to loopback. A remote browser needs a reachable, trusted **HTTPS** endpoint for `/video/`; installing the plugin alone does not provision one.

## 1. Configure the origin

Create `$PASEO_HOME/streaming-video.json`, default `~/.paseo/streaming-video.json`:

```json
{
  "port": 9780,
  "publicBaseUrl": "https://video.example.com",
  "localBaseUrl": "http://127.0.0.1:9780",
  "allowedRoots": ["/absolute/path/to/video-outputs"],
  "cacheDir": "/absolute/path/to/private-video-cache",
  "cacheBudget": 2147483648
}
```

Use your own existing source directories; keep the cache private. `publicBaseUrl` is an origin without a path or trailing slash. `localBaseUrl` explicitly permits loopback browser tests with non-Secure HTTP session cookies. Remote HTTPS sessions use Secure cookies; neither entry enables CORS.

```sh
chmod 600 ~/.paseo/streaming-video.json
paseo plugin install /absolute/path/to/paseo-streaming-video --json
```

The server never accepts arbitrary-path registration over HTTP. File preparation is a Paseo plugin RPC within the configured directory boundary.

## 2. Route HTTPS to the origin

If the daemon and reverse proxy are on different machines, run a separate reverse tunnel **from the daemon machine**:

```sh
ssh -NT -o ExitOnForwardFailure=yes \
  -o ServerAliveInterval=20 -o ServerAliveCountMax=3 \
  -R 127.0.0.1:18080:127.0.0.1:9780 video-tunnel
```

Configure `video-tunnel` in SSH config for your own host and a dedicated key. Use a tunnel-only remote account, remote forwarding only, `PermitListen 127.0.0.1:18080`, `PermitOpen none`, no TTY/agent/X11 forwarding and no command execution. Keep the listener private. A direct HTTPS reverse proxy on the same machine can use `127.0.0.1:9780` instead of the tunnel port.

Inside an **existing TLS-enabled Nginx server block**, add:

```nginx
location /video/ {
    proxy_pass http://127.0.0.1:18080;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header Connection "";
    proxy_buffering off;
    proxy_request_buffering off;
    proxy_read_timeout 300s;
    proxy_send_timeout 300s;
    access_log off;
}
```

Keep your certificate configuration and existing Paseo relay routes intact. Validate with `nginx -t` before reload. Do not publish port 9780 or 18080. The browser must trust the HTTPS certificate; a certificate error is not fixed by increasing buffers or disabling certificate validation.

For persistence, manage the tunnel with your preferred service manager. A Linux user service can use this command as `ExecStart`, `Restart=always`, `RestartSec=5`, and `WantedBy=default.target`.

## 3. Playback and validation

Open an allowed MP4 in Paseo and select **Streaming Video → Play in browser**. The file panel prepares the link automatically. For a local test only, replace the origin of a newly generated link with `http://127.0.0.1:9780`, keeping its path and fragment. Do not post grants or session cookies in logs or issues.

```sh
paseo plugin ls --json
paseo plugin logs streaming-video --json
npm run check
npm test
```

`npm run inspect -- /path/video.mp4` checks codec and MP4 box layout. `scripts/probe-range.mjs` accepts private `VIDEO_URL` / `VIDEO_COOKIE` environment variables for authenticated HTTP checks. `scripts/test-browser.mjs` can test local Chrome with OpenCLI using a private JSON file containing a prepare RPC result; keep that file outside the repository.

## Diagnostics

Diagnostics are **off by default**. Opt in by adding an absolute `diagnosticsPath` to the origin config, then reload the plugin. The origin file is bounded to 10 MiB and receives HTTP outcomes, media metadata, file-stream completion/cancellation and authenticated player samples. Grants, cookies and local source paths are not logged; metadata includes the video basename and browser user agent.

Player telemetry is a small same-origin POST protected by the video's session cookie. It records buffer depth, waiting events and dropped frames every five seconds during playback. `networkEstimateMbps` is the browser's estimated connection downlink, **not measured download throughput**. Nginx's delivered byte count and request duration are needed for transfer analysis; if enabling temporary proxy logs, exclude query strings, cookies and authorization bodies and configure rotation.

Remove `diagnosticsPath` and reload to stop origin diagnostics. Reload invalidates live playback grants and sessions, so reopen videos from Paseo afterwards. Raw production logs stay outside Git.

## Cache and rollback

A full remux cache produces an explicit error. Stop/disable the plugin before removing unused cache files; source videos are not cache files. There is no automatic live-cache eviction.

```sh
paseo plugin disable streaming-video --json
```

Stop the optional tunnel service and remove only the `/video/` proxy configuration you added after validating unrelated changes. To restore a previous plugin, reinstall its source with the Paseo CLI. Reloading a plugin does not require restarting the Paseo daemon.
