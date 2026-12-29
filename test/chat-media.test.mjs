import test from "node:test";
import assert from "node:assert/strict";
import {
  extractMediaPaths,
  resolveMediaPath,
  mediaDisplayName,
} from "../shared/chat-media.mjs";

test("extractMediaPaths finds file://, absolute, and workspace-relative media paths while ignoring http(s) URLs", () => {
  const text = [
    "对比视频已放入：",
    "- Paseo 路径：`.local-view/media/robot_console_before_after.mp4`",
    "- 本地链接：[demo](file:///home/amd/codes/embodied-agent/.local-view/media/robot_console_before_after.mp4)",
    "- 音频：/home/amd/audio/sample.WAV",
    "- 网页直链：http://100.74.128.99:18899/compare.mp4",
    "- HTTPS：https://example.com/demo.mp4",
  ].join("\n");

  const paths = extractMediaPaths(text);
  assert.deepEqual(paths, [
    ".local-view/media/robot_console_before_after.mp4",
    "/home/amd/codes/embodied-agent/.local-view/media/robot_console_before_after.mp4",
    "/home/amd/audio/sample.WAV",
  ]);
});

test("resolveMediaPath joins workspace-relative paths with agent cwd and keeps absolute paths", () => {
  assert.equal(
    resolveMediaPath(
      ".local-view/media/compare.mp4",
      "/home/amd/codes/embodied-agent/",
    ),
    "/home/amd/codes/embodied-agent/.local-view/media/compare.mp4",
  );
  assert.equal(
    resolveMediaPath("./demos/out.mp3", "/home/amd/codes/repo"),
    "/home/amd/codes/repo/demos/out.mp3",
  );
  assert.equal(
    resolveMediaPath("/tmp/a.mp4", "/home/amd/codes/repo"),
    "/tmp/a.mp4",
  );
});

test("mediaDisplayName returns basename for posix and windows paths", () => {
  assert.equal(
    mediaDisplayName(".local-view/media/robot_console_before_after.mp4"),
    "robot_console_before_after.mp4",
  );
  assert.equal(mediaDisplayName("C:\\Users\\amd\\clip.mp4"), "clip.mp4");
});
