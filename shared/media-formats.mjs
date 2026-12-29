// Shared by file-panel registration and server validation; no automatic transcoding.
export const mediaFormats = {
  ".mp4": { kind: "video", contentType: "video/mp4" },
  ".mp3": { kind: "audio", contentType: "audio/mpeg", codecs: ["mp3"] },
  ".wav": { kind: "audio", contentType: "audio/wav", codecs: ["pcm_u8", "pcm_s16le", "pcm_s24le", "pcm_s32le", "pcm_f32le"] },
  ".m4a": { kind: "audio", contentType: "audio/mp4", codecs: ["aac"] },
  ".aac": { kind: "audio", contentType: "audio/aac", codecs: ["aac"] },
  ".flac": { kind: "audio", contentType: "audio/flac", codecs: ["flac"] },
  ".ogg": { kind: "audio", contentType: "audio/ogg", codecs: ["vorbis", "opus"] },
  ".opus": { kind: "audio", contentType: "audio/ogg", codecs: ["opus"] },
};
