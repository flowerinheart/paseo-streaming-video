# Paseo Streaming Video

**A streaming video loading plugin for the [Paseo](https://github.com/getpaseo/paseo) ecosystem.** Preview large MP4 files from your remote coding machine in a browser—start playing before the whole file downloads, then seek straight to the part you need.

[简体中文](README.zh-CN.md) · [Installation](#installation) · [How it works](#how-it-works) · [Benchmark evidence](docs/verification.md)

## Inline media cards (0.2.0)

Assistant replies containing local or workspace-relative media paths show playback cards on desktop/web, including with Better Paseo. Press **Play inline** and use the video’s top-right **Fullscreen** button. Fullscreen preserves the playback session and source aspect ratio. Native mobile clients use browser playback.

Plugins run on the daemon that owns the workspace. Update the installation on every paired daemon, then reload it. See [release changes](CHANGELOG.md).

## Large videos, fast response

**148 MB video · ~61 ms to first frame · ~171 ms to seek to minute 5**

In a local Chrome test, a 330-second MP4 presented its first frame with only **4.7 seconds buffered**. Playback did not wait for the complete 148 MB download.

| Measured result | Value | Test conditions |
| --- | --- | --- |
| First rendered frame after play | **60.5 ms** | Local Chrome, prepared faststart MP4, muted automation |
| Seek to an unbuffered position at 300 seconds | **170.8 ms** | Same 148 MB / 330-second video; rendered frame |
| HTTPS transfer through a separate reverse tunnel | **9.72–11.46 MB/s** | Three full transfers of a 9.87 MB sample, local machine → Shanghai → local client |

These are recorded single-run startup/seek results and three throughput measurements, not Android P95 or a guarantee for other networks. A later diagnostic run measured 11.12–11.71 MB/s on that HTTPS route. See [measurement details](docs/verification.md) and [diagnostic evidence](docs/diagnosis-2026-10-30.md).

### Compared with the existing video-panel plugin

The [existing video-panel](https://github.com/ortschun/paseo-video-panel/blob/main/OVERVIEW.md) documents that **the whole file is read from the daemon before playback starts**. This plugin removes that whole-file startup wait using native browser playback and HTTP byte ranges.

| | Existing `video-panel` | `streaming-video` |
| --- | --- | --- |
| Startup | Wait for the complete file | Start from the initial required byte ranges |
| Large-file loading | Whole file travels through Paseo's file API | Separate HTTP stream with backpressure |
| Seeking | Uses the already loaded file | Request an unbuffered region with HTTP Range |
| Android | Its documented document-viewer path cannot show video | Open the authorized stream in Chrome / an external browser |
| Entry | Inline file viewer | Automatically prepared **Play in browser** / **Copy playback link** buttons |

**The acceleration is a change from whole-file loading to on-demand loading.** We have not recorded a same-device, same-network head-to-head startup benchmark against `video-panel`, so we do not claim a measured “N× faster” multiplier. Android Chrome was confirmed as the user's browser and playback was reported smooth after an earlier transient issue; a full instrumented Android benchmark is still pending.

## Installation

Requires a plugin-capable Paseo app and daemon (tested: **0.14.0**), Node.js **22+** to build, and `ffmpeg` / `ffprobe` on the daemon machine. **Linux, macOS and Windows** daemons are supported.

```sh
git clone https://github.com/flowerinheart/paseo-streaming-video.git
cd paseo-streaming-video
npm ci
npm run check
npm test
paseo plugin install "$PWD" --json
```

Plugins must be enabled in Paseo (`"pluginsEnabled": true` in `~/.paseo/config.json`). Install ffmpeg with your package manager, e.g. `winget install Gyan.FFmpeg`, `brew install ffmpeg` or `apt install ffmpeg`, then restart Paseo so the daemon sees the new `PATH`.

### Quick start: choose how the phone reaches the video

The browser fetches the video over HTTP, and the hosted relay `relay.paseo.sh` only carries Paseo's own encrypted traffic. So the plugin needs one of the routes below. All of them are set in the optional `~/.paseo/streaming-video.json` (or `$PASEO_HOME/streaming-video.json`). The panel shows which route a link uses and warns when a link only works on the daemon machine.

| Route | Needs | `streaming-video.json` |
| --- | --- | --- |
| **Daemon machine only** (default) | nothing | none |
| **Same Wi-Fi** | phone and computer on one network; allow the port in the firewall | `{"lan": true}` |
| **Your own HTTPS entry** (Tailscale Funnel, Cloudflare Tunnel, any reverse proxy to `127.0.0.1:9780`) | that tool | `{"publicBaseUrl": "https://videos.example.com"}` |
| **Self-hosted Paseo relay** (recommended for remote use) | run `gateway/install.sh` once on the relay VPS | `{"gateway": {}}`, or `{"gateway": {"proxy": "relay"}}` when port 22 is blocked |

With the gateway, the address comes from your Paseo relay setting and server ID. Adding a machine means signing its key with `node gateway/sign.mjs <ca-key> "<key from plugin logs>"`; the VPS is not touched again. MP4 video and MP3, WAV, M4A, AAC, FLAC, OGG and OPUS audio files can be served, every link is a short-lived one-time grant, and `allowedRoots` (default: your home directory) narrows which directories qualify.

All options, the Nginx snippet, the gateway and Windows notes are in the [English deployment guide](docs/deployment.en.md) / [中文部署说明](docs/deployment.md).

Open a supported media file in Paseo, select **Streaming Media**, then press **Play in browser**. No manual “generate link” step. **Copy playback link** is equally prominent.

## English and Chinese

- The plugin panel and preparation errors follow Paseo's selected app language.
- The standalone player follows the browser language and includes an **English / 中文** selector. Its choice is saved locally when browser storage is available.
- English is the fallback for other languages. Both UI and README are maintained in English and Simplified Chinese.

## How it works

```mermaid
flowchart LR
    P[Paseo file panel] -->|Prepare link: metadata only| O[Local plugin origin]
    P -->|Open authorized link| B[Browser native video player]
    B -->|HTTPS + HTTP Range| H[HTTPS reverse proxy]
    H -->|Built-in SSH reverse tunnel| O
    O -->|Bounded file stream| F[Original faststart MP4 or remux cache]
```

**H.264 / yuv420p + AAC MP4 → faststart → HTTP Range → native HTML5 video.** No whole-file Blob, base64 transfer, HLS/DASH stack, GPU, database, or player SDK is required. Files with a trailing `moov` atom are remuxed locally with `-c copy +faststart`; the source file is unchanged and codecs are not transcoded.

The origin binds to **127.0.0.1**. Only selected regular files under explicitly allowed realpath roots can be registered. A short-lived, one-use grant in the URL fragment is exchanged for an asset-scoped HttpOnly session cookie; grants and media paths are not public registration endpoints. HTTPS sessions use Secure cookies. Changed files invalidate subsequent requests.

## Limits and troubleshooting

- First version: completed-file MP4 VOD. HEVC, 10-bit video, and incompatible audio need conversion first; there is no automatic transcoding or adaptive bitrate ladder.
- Links can be opened once within **5 minutes**; sessions last **1 hour**. Reopening an old browser page or refreshing a redeemed link may fail. Reopen the file panel in Paseo to get a fresh link. Plugin reloads invalidate existing links and sessions.
- Limits: **4** concurrent media transfers, **64** registered assets, **256** live grants/sessions, default **2 GiB** remux cache. The cache reports full instead of deleting live files automatically.
- Do not modify a source video while watching it. An open file descriptor is not an immutable filesystem snapshot.
- Optional bounded diagnostics record HTTP outcomes, buffer depth and dropped frames. The [deployment guide](docs/deployment.en.md#diagnostics) explains how to opt in; production credentials and video content must remain outside Git.
- Slow mobile playback needs mobile HTTP/buffer/frame evidence. Desktop throughput alone cannot locate a mobile bottleneck.

## Development

```sh
npm run check                    # typecheck + regenerate embedded player
npm test                         # auth, Range, cancellation, diagnostics and i18n
npm run inspect -- /path/video.mp4
paseo plugin reload streaming-video --json
```

Run `npm run check` before reloading after editing the player or translations. The embedded static assets survive Paseo's server bundling. Tests generate their own small media fixture; user videos and raw logs are excluded from Git.

[Research](docs/research.md) · [Architecture](docs/adr/0001-progressive-mp4.md) · [Interface design](docs/design.md) · [Further acceptance targets](docs/acceptance.md)

Community plugin; not an official Paseo component.

## Audio preview

Supports MP3, PCM WAV (including 16-bit PCM and float32), AAC (M4A/ADTS), FLAC, Vorbis/Opus OGG and OPUS. Audio uses native browser controls for play, pause, volume and seeking, with authenticated HTTP Range reads from the original file. Embedded MP3/M4A cover art is allowed. Unsupported codecs are rejected; no automatic transcoding is performed.

AAC/M4A playback requires browser AAC support. The local test Chromium lacks that decoder; browser playback and seeking were verified for MP3, PCM WAV, FLAC, OGG and OPUS.
