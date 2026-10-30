import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
export const prepareVideo = defineRpc({
  name: "streaming-video.prepare",
  input: z.object({
    path: z.string().max(4096),
    language: z.enum(["en", "zh"]).default("en"),
  }),
  output: z.object({
    name: z.string(),
    url: z.string(),
    duration: z.number(),
    size: z.number(),
    lanUrl: z.string().optional(),
    transport: z.enum(["gateway", "tunnel", "public", "local"]).default("local"),
    warning: z.string().optional(),
  }),
});
