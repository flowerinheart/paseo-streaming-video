import type {
  PluginClientContext,
  PluginFilePanelProps,
} from "@getpaseo/plugin/client";
import { useRpc } from "@getpaseo/plugin/client";
import { copyText } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { prepareVideo } from "./shared/video";
import { openExternal } from "./client/web";
function VideoPanel({ file, theme }: PluginFilePanelProps) {
  const prepare = useRpc(prepareVideo);
  const playback = useQuery({
    queryKey: ["streaming-video", "playback-link", file.path],
    queryFn: () => prepare({ path: file.path }),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    // Refresh before the server's five-minute grant lifetime expires.
    refetchInterval: 4 * 60 * 1000,
    refetchIntervalInBackground: false,
  });
  const [message, setMessage] = useState("");
  const text = { color: theme.colors.foreground },
    button = {
      padding: 12,
      backgroundColor: "#15803d",
      minHeight: 48,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      borderRadius: 8,
      marginVertical: 8,
    };
  return (
    <View style={{ padding: 16, gap: 12 }}>
      <Text style={text}>{file.name}</Text>
      <Text style={text}>在浏览器流式播放，可拖动进度。</Text>
      {playback.isPending && (
        <Text style={text}>正在准备浏览器播放…</Text>
      )}
      {playback.error && (
        <>
          <Text style={text}>{playback.error.message}</Text>
          <Pressable
            accessibilityRole="button"
            style={button}
            disabled={playback.isFetching}
            onPress={() => void playback.refetch()}
          >
            <Text style={{ color: "#ffffff", fontWeight: "600" }}>
              {playback.isFetching ? "正在重试…" : "重试"}
            </Text>
          </Pressable>
        </>
      )}
      {playback.data && !playback.error && (
        <>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="在浏览器播放"
            style={button}
            onPress={() => {
              openExternal(playback.data!.url).catch(() =>
                setMessage("请复制链接，用浏览器打开"),
              );
            }}
          >
            <Text style={{ color: "#ffffff", fontWeight: "600" }}>
              在浏览器播放
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            style={button}
            onPress={() => {
              copyText(playback.data!.url)
                .then(() => setMessage("已复制链接"))
                .catch(() => setMessage("复制失败"));
            }}
          >
            <Text style={{ color: "#ffffff", fontWeight: "600" }}>
              复制播放链接
            </Text>
          </Pressable>
        </>
      )}
      <Text style={text}>{message}</Text>
    </View>
  );
}
export default function contribute(client: PluginClientContext) {
  client.addFilePanel({
    id: "streaming-video",
    title: "流式视频",
    icon: "Film",
    files: { extensions: ["mp4"] },
    Component: VideoPanel,
  });
  return () => {};
}
