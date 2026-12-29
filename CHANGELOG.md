# Changelog

## 0.2.0 — 2026-12-29

- Show media cards below assistant replies, including replies rendered by Better Paseo on Paseo 0.14 and 0.20.
- Play MP4 video and supported audio inline on desktop/web. Native mobile clients retain browser playback.
- Request fullscreen from the main Paseo frame. Keep the same iframe and playback session when entering and exiting fullscreen.
- Remove the embedded watch page’s 1100px width limit. Fit video to the fullscreen viewport while preserving its aspect ratio.
- Support MP3, PCM WAV, M4A/AAC, FLAC, Vorbis/Opus OGG and OPUS audio without transcoding.
- Prepare a fresh single-use link for each file-panel open, copy or LAN action.
- Use partitioned cookies for HTTPS embedded sessions and preserve authenticated HTTP Range requests.
- Scope Better Paseo cards to the agent’s owning host when multiple daemons are paired.

Validated with the installed plugin on Ubuntu Paseo desktop, including MP4/WAV playback, native fullscreen entry/exit and 1920×1080 embedded layout. The automated suite covers 28 cases. Native mobile clients and Windows/macOS GUIs have not been manually verified for this release.
