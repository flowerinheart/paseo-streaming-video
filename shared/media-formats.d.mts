export const mediaFormats: Readonly<Record<string, {
  kind: "audio" | "video";
  contentType: string;
  codecs?: readonly string[];
}>>;
