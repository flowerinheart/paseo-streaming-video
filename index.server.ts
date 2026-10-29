import type { PluginServerContext } from "@getpaseo/plugin/server";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { MediaService } from "./server/media-service.mjs";
import { prepareVideo } from "./shared/video";
export default function contribute(server: PluginServerContext) {
  const home = process.env.PASEO_HOME || path.join(homedir(), ".paseo");
  const config = JSON.parse(
    readFileSync(path.join(home, "streaming-video.json"), "utf8"),
  );
  const service = new MediaService(config);
  const ready = service.start();
  ready.catch(() => {});
  server.handle(prepareVideo, async ({ path, language }) => {
    await ready;
    return service.prepare(path, language);
  });
  return () => {
    service.close();
  };
}
