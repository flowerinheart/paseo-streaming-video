import type {
  PluginClientContext,
  PluginFilePanelProps,
} from "@getpaseo/plugin/client";
import { useRpc } from "@getpaseo/plugin/client";
import { ExternalLink, copyText } from "@getpaseo/plugin/client/ui";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { prepareVideo } from "./shared/video";
function VideoPanel({ file, theme }: PluginFilePanelProps) {
  const prepare = useRpc(prepareVideo),
    mutation = useMutation({ mutationFn: prepare });
  const [message, setMessage] = useState("");
  const text = { color: theme.colors.foreground },
    button = {
      padding: 12,
      backgroundColor: theme.colors.accent,
      borderRadius: 8,
      marginVertical: 8,
    };
  return (
    <View style={{ padding: 16, gap: 12 }}>
      <Text style={text}>{file.name}</Text>
      <Text style={text}>在浏览器流式播放，可拖动进度。</Text>
      <Pressable
        accessibilityRole="button"
        style={button}
        disabled={mutation.isPending}
        onPress={() => {
          setMessage("");
          mutation.mutate({ path: file.path });
        }}
      >
        <Text style={{ color: theme.colors.accentForeground }}>
          {mutation.isPending ? "正在准备…" : "生成播放链接"}
        </Text>
      </Pressable>
      {mutation.error && <Text style={text}>{mutation.error.message}</Text>}
      {mutation.data && (
        <>
          <ExternalLink
            href={mutation.data.url}
            onError={() => setMessage("请复制链接，用浏览器打开")}
          >
            在浏览器播放
          </ExternalLink>
          <Pressable
            accessibilityRole="button"
            style={button}
            onPress={() => {
              copyText(mutation.data!.url)
                .then(() => setMessage("已复制链接"))
                .catch(() => setMessage("复制失败"));
            }}
          >
            <Text style={{ color: theme.colors.accentForeground }}>
              复制播放链接
            </Text>
          </Pressable>
          <Text style={text}>
            链接 5 分钟内首次打开有效。重新观看可再生成。
          </Text>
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
