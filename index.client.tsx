import type {
  PluginClientContext,
  PluginFilePanelProps,
} from "@getpaseo/plugin/client";
import {
  useRpc,
  defineTranslations,
  useTranslation,
} from "@getpaseo/plugin/client";
import { copyText } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { prepareVideo } from "./shared/video";
import { openExternal } from "./client/web";
import { messages, languageFor } from "./shared/i18n.mjs";
import type { MessageKey } from "./shared/i18n.mjs";
const translations = defineTranslations({ resources: messages });
function VideoPanel({ file, theme }: PluginFilePanelProps) {
  const prepare = useRpc(prepareVideo);
  const { locale, t } = useTranslation(translations);
  const language = languageFor(locale);
  const playback = useQuery({
    queryKey: ["streaming-video", "playback-link", file.path, language],
    queryFn: () => prepare({ path: file.path, language }),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    // Refresh before the server's five-minute grant lifetime expires.
    refetchInterval: 4 * 60 * 1000,
    refetchIntervalInBackground: false,
  });
  const [message, setMessage] = useState<MessageKey | null>(null);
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
      <Text style={text}>{t("hint")}</Text>
      {playback.isPending && <Text style={text}>{t("preparing")}</Text>}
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
              {t(playback.isFetching ? "retrying" : "retry")}
            </Text>
          </Pressable>
        </>
      )}
      {playback.data && !playback.error && (
        <>
          {playback.data.warning && (
            <Text style={{ color: "#b45309" }}>{playback.data.warning}</Text>
          )}
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t("open")}
            style={button}
            onPress={() => {
              openExternal(playback.data!.url).catch(() =>
                setMessage("openFailed"),
              );
            }}
          >
            <Text style={{ color: "#ffffff", fontWeight: "600" }}>
              {t("open")}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            style={button}
            onPress={() => {
              copyText(playback.data!.url)
                .then(() => setMessage("copied"))
                .catch(() => setMessage("copyFailed"));
            }}
          >
            <Text style={{ color: "#ffffff", fontWeight: "600" }}>
              {t("copy")}
            </Text>
          </Pressable>
          {playback.data.lanUrl && (
            <>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={t("openLan")}
                style={{ ...button, backgroundColor: "#1d4ed8" }}
                onPress={() => {
                  openExternal(playback.data!.lanUrl!).catch(() =>
                    setMessage("openFailed"),
                  );
                }}
              >
                <Text style={{ color: "#ffffff", fontWeight: "600" }}>
                  {t("openLan")}
                </Text>
              </Pressable>
              <Text style={text}>{t("lanHint")}</Text>
            </>
          )}
        </>
      )}
      <Text style={text}>{message ? t(message) : ""}</Text>
    </View>
  );
}
export default function contribute(client: PluginClientContext) {
  client.addFilePanel({
    id: "streaming-video",
    title: translations.message("panelTitle"),
    icon: "Film",
    files: { extensions: ["mp4", "mp3"] },
    Component: VideoPanel,
  });
  return () => {};
}
