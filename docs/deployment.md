# 部署和回滚

## 本机配置

`~/.paseo/streaming-video.json` 权限 0600：

```json
{
  "port": 9780,
  "publicBaseUrl": "https://YOUR_HOST",
  "localBaseUrl": "http://127.0.0.1:9780",
  "allowedRoots": ["/absolute/path/to/outputs"],
  "cacheDir": "/absolute/path/to/private-cache",
  "cacheBudget": 2147483648
}
```

publicBaseUrl 是浏览器可访问的 HTTPS 源站，不含路径。localBaseUrl 是明确允许的本机浏览器测试源站；本机 HTTP 会话不加 Secure，公网 HTTPS 会话加 Secure。两个入口不开放 CORS。公共登记接口不存在，必须由已连接的 Paseo 通过插件 RPC 选择文件。

本次部署为上海既有中继新增 `/video/`，转发到 `127.0.0.1:18080`，关闭缓冲和媒体访问日志，保留既有 `/ssh`、Paseo 中继与证书续期。Nginx 原配置备份在服务器 `/etc/nginx/sites-available/paseo-relay.before-video`。

独立系统用户 `paseo-video` 使用专用 Ed25519 密钥，只允许反向监听 `127.0.0.1:18080`；禁用命令执行、TTY、agent/X11 转发和本地 TCP 转发。与日常管理 SSH 密钥分离。

本机用户服务 `~/.config/systemd/user/paseo-video-tunnel.service`：

```ini
[Unit]
Description=Paseo streaming video Shanghai reverse tunnel
After=network-online.target
[Service]
ExecStart=/usr/bin/ssh -NT -o ExitOnForwardFailure=yes -o ServerAliveInterval=20 -o ServerAliveCountMax=3 -R 127.0.0.1:18080:127.0.0.1:9780 paseo-video-tunnel
Restart=always
RestartSec=5
[Install]
WantedBy=default.target
```

SSH 主机 `paseo-video-tunnel` 使用现有 HTTPS WebSocket ProxyCommand，应根据自己的主机、专用密钥和已有网络配置设置。启动使用 `systemctl --user enable --now paseo-video-tunnel`。无需增加公网媒体端口。

## 排查

```sh
paseo plugin ls --json
paseo plugin logs streaming-video --json
systemctl --user status paseo-video-tunnel
```

浏览器“Privacy error”是证书验证失败，不能通过插件修复。本机 Chrome 此次在办公网络下遇到该错误，本机 HTTP 实播与带现有企业 CA 的公网 HTTPS 请求分开验证；未关闭 TLS 验证。手机应直接验证上海公网证书。

缓存满时停止插件、删除不再需要的缓存，再启用；原视频不会被缓存清理删除。不要在播放中删除缓存。

## 回滚

停用新插件和隧道：

```sh
paseo plugin disable streaming-video --json
systemctl --user disable --now paseo-video-tunnel
```

如需恢复旧插件，可从仍保留的旧源码 checkout 用 `paseo plugin install /path/to/old/checkout` 重新安装。Paseo 配置替换前备份为 `~/.paseo/config.before-streaming-video.json`；不要盲目整份覆盖之后产生的新配置。恢复 Nginx 时先核对其它变更，再还原备份、执行 `nginx -t` 后 reload。无需重启 Paseo daemon。
