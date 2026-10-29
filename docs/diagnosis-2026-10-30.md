# 手机卡顿排查：已确认的证据与待复现项

本次尚不能确定手机卡顿的具体根因：启用诊断后没有收到 Android 播放请求。现有证据只能证明当前本机和上海通道工作正常，不能代替手机的那次网络与解码情况。

## 版本对比

绿色按钮改动 `fa8d2e4 → f170c9c` 没有改变视频服务器、播放器或嵌入资源，其 Git blob 完全相同：

| 文件 | 两个版本的 blob |
| --- | --- |
| server/media-service.mjs | 2917f9614ba13d189524fc1be67529d8407fca6c |
| public/player.js | 64b479c2cab0e0aa917ff9558472e2e3e0851936 |
| server/player-assets.mjs | 9599511f0e6b38e79fc48db3b6c55a4c0feffcc9 |

变化是客户端按钮样式和打开浏览器入口。不能仅凭这个对比排除“打开了不同浏览器或网络代理”的可能。

## 历史错误

上海 `/var/log/nginx/error.log` 在北京时间 **02:43:58** 有一次：

```text
upstream prematurely closed connection while sending to client
request: GET /video/assets/<asset-id>
```

当时未启用媒体 access log，没有该请求的 UA、实际传输字节、Range 和耗时。无法证明这是用户手机，也无法从单条错误确定卡顿由连接中断造成。Paseo 日志最后一次当时的插件加载完成为 **02:43:42.315**；不能把17秒后的错误直接等同为插件重载中断。

## 当前复测

北京时间 **02:49:07–08**，Nginx 视频日志记录：

```json
{"status":200,"bytes":9866466,"seconds":0.837,"upstreamStatus":"200"}
{"status":200,"bytes":9866466,"seconds":0.787,"upstreamStatus":"200"}
{"status":200,"bytes":9866466,"seconds":0.846,"upstreamStatus":"200"}
```

Node客户端完整流式接收测量分别为 **11.23、11.71、11.12 MB/s**。Nginx耗时与客户端耗时口径不同，不能混为同一数值。本机 origin 记录三次 `completed=true`、`failure=null`、`bytesRead=9866466`，每次只占一个媒体连接，没有并发上限问题。

本机 Chrome 真实播放：`firstFrameMs≈71.7`。第8.746秒采样 `bufferedAhead=13.253609`、`readyState=4`、`stalls=0`、`droppedFrames=0`。样本22秒、H.264/AAC、1280×704/24fps、平均3.59Mbps。该结果属于本机HTTP，不是手机HTTPS测试。

上海机器当次负载0.09，可用内存972MiB；隧道自01:48:07持续运行，期间没有新重连日志。这只是当次资源状态，不保证所有时刻。

## 已增加的诊断

- 上海 `/var/log/nginx/video-diagnostics.jsonl`：UA、Range、HTTP状态、实际body字节、请求和上游耗时；不记录query、cookie或授权body。日志轮转上限配置在 `/etc/logrotate.d/paseo-video-diagnostics`。
- 本机 `~/.paseo/streaming-video-diagnostics.jsonl`：文件编码/码率/尺寸、请求结果、文件流读取/取消、授权后的播放器缓冲/丢帧/等待/错误采样；累计文件上限10MiB。
- 播放器每5秒采样，只有该视频的有效session才能上传；页面不传grant、Cookie值或本地路径。网络downlink是浏览器估算字段 `networkEstimateMbps`，不当成实际HTTP吞吐。
- 新日志区分服务端ISO时间 `time` 和客户端播放位置 `position`。最初诊断版本的player行把播放位置写入time；该批原始证据保留，可通过紧邻的 `/events` HTTP日志对应接收时间。

原始快照在本地 `reports/diagnosis/`，不提交敏感日志到Git。诊断开关为本机配置的 `diagnosticsPath`；排查结束可移除该字段并reload停用origin日志，同时恢复Nginx视频access_log off。

## 下一次手机复现如何判定

请重新打开同一MP4，播放30秒，说明浏览器及卡顿时刻。查看：

- 缓冲接近0、readyState降到2，且HTTP传输慢：优先定位网络/代理/源站到手机这一段；比较origin完成时间与Nginx实际下发耗时。
- 缓冲充足而 droppedFrames持续增加：优先定位浏览器/解码能力，不能归因带宽。
- 429/410/403或截断响应：对应并发上限/文件变化/授权/传输中断，须核对相同asset和请求时刻。

需要真实Android这次请求后，才能形成用户要求的、带日志的根因结论。

## 后续补充

用户确认浏览器为手机 Chrome，并报告现已恢复流畅。04:31 两次 Android Chrome 请求的授权返回403，没有进入视频传输，不能据此解释先前卡顿。历史根因仍未确定。
