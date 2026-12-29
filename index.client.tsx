import { attachBetterPaseo } from "./client/better-paseo";
import type {
  PluginClientContext,
  PluginFilePanelProps,
  PluginTimelineItemProps,
} from "@getpaseo/plugin/client";
import {
  useAgent,
  useRpc,
  defineTranslations,
  useTranslation,
} from "@getpaseo/plugin/client";
import { Markdown, copyText } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { inlinePlayer } from "./client/inline-player";
import { createElement, useState, useEffect, useRef } from "react";
import { Platform, View, Text, Pressable } from "react-native";
import { z } from "zod";
import { prepareVideo } from "./shared/video";
import { mediaFormats } from "./shared/media-formats.mjs";
import {
  extractMediaPaths,
  resolveMediaPath,
  mediaDisplayName,
} from "./shared/chat-media.mjs";
import { openExternal } from "./client/web";
import { messages, languageFor } from "./shared/i18n.mjs";
import type { MessageKey } from "./shared/i18n.mjs";

const translations = defineTranslations({ resources: messages });
const CHAT_MEDIA_CARD_KIND = "media-card";
const GRANT_TTL_MS = 4 * 60 * 1000;

const chatMediaCardSchema = z.object({
  text: z.string(),
  paths: z.array(z.string()).min(1),
});

type ChatMediaCardData = z.infer<typeof chatMediaCardSchema>;
type PreparedLink = {
  url: string;
  lanUrl?: string;
  warning?: string;
};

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
    refetchInterval: GRANT_TTL_MS,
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
              void playback.refetch().then(({ data, error }) => {
                if (error || !data) return;
                return openExternal(data.url).catch(() =>
                  setMessage("openFailed"),
                );
              });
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
              void playback.refetch().then(({ data, error }) => {
                if (error || !data) return;
                return copyText(data.url)
                  .then(() => setMessage("copied"))
                  .catch(() => setMessage("copyFailed"));
              });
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
                  void playback.refetch().then(({ data, error }) => {
                    if (error || !data?.lanUrl) return;
                    return openExternal(data.lanUrl).catch(() =>
                      setMessage("openFailed"),
                    );
                  });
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

function InlineMedia({
  url,
  title,
  video,
  zh,
}: {
  url: string;
  title: string;
  video: boolean;
  zh: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const player = inlinePlayer(url, title, video, zh);
    host.current?.append(player);
    return () => player.remove();
  }, [url, title, video, zh]);
  return createElement("div", { ref: host });
}

function ChatMediaRow({
  rawPath,
  resolvedPath,
  theme,
}: {
  rawPath: string;
  resolvedPath: string;
  theme: PluginTimelineItemProps<ChatMediaCardData>["theme"];
}) {
  const prepare = useRpc(prepareVideo);
  const { locale, t } = useTranslation(translations);
  const language = languageFor(locale);
  const [link, setLink] = useState<PreparedLink | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const isWeb = Platform.OS === "web";
  const isAudio = !/\.mp4$/i.test(rawPath);

  async function ensureLink(): Promise<PreparedLink | null> {
    // Grants are single use. Each action needs its own link.
    setBusy(true);
    setStatus(null);
    try {
      const res = await prepare({ path: resolvedPath, language });
      const next: PreparedLink = {
        url: res.url,
        lanUrl: res.lanUrl,
        warning: res.warning,
      };

      return next;
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      setBusy(false);
    }
  }

  const chipButton = {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: "#15803d",
    alignItems: "center" as const,
    justifyContent: "center" as const,
  };

  return (
    <View
      style={{
        padding: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
        gap: 6,
      }}
    >
      <Text style={{ color: theme.colors.foreground, fontWeight: "600" }}>
        {mediaDisplayName(rawPath)}
      </Text>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
        {rawPath}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Pressable
          accessibilityRole={isWeb ? "button" : "link"}
          accessibilityLabel={t("open")}
          style={chipButton}
          disabled={busy}
          onPress={() => {
            if (isWeb && expanded) {
              setExpanded(false);
              return;
            }
            void ensureLink().then((prepared) => {
              if (!prepared) return;
              if (isWeb) {
                setLink(prepared);
                setExpanded(true);
                return;
              }
              openExternal(prepared.url).catch(() =>
                setStatus(t("openFailed")),
              );
            });
          }}
        >
          <Text style={{ color: "#ffffff", fontWeight: "600", fontSize: 13 }}>
            {busy
              ? t("preparing")
              : isWeb
                ? expanded
                  ? language === "zh"
                    ? "收起播放器"
                    : "Hide player"
                  : language === "zh"
                    ? "原地播放"
                    : "Play inline"
                : t("open")}
          </Text>
        </Pressable>
        {isWeb && (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t("open")}
            style={{ ...chipButton, backgroundColor: theme.colors.surface2 }}
            disabled={busy}
            onPress={() => {
              void ensureLink().then((prepared) => {
                if (!prepared) return;
                openExternal(prepared.url).catch(() =>
                  setStatus(t("openFailed")),
                );
              });
            }}
          >
            <Text
              style={{
                color: theme.colors.foreground,
                fontWeight: "600",
                fontSize: 13,
              }}
            >
              {t("open")}
            </Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          style={{ ...chipButton, backgroundColor: theme.colors.surface2 }}
          disabled={busy}
          onPress={() => {
            void ensureLink().then((prepared) => {
              if (!prepared) return;
              copyText(prepared.url)
                .then(() => setStatus(t("copied")))
                .catch(() => setStatus(t("copyFailed")));
            });
          }}
        >
          <Text
            style={{
              color: theme.colors.foreground,
              fontWeight: "600",
              fontSize: 13,
            }}
          >
            {t("copy")}
          </Text>
        </Pressable>
        {link?.lanUrl && (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t("openLan")}
            style={{ ...chipButton, backgroundColor: "#1d4ed8" }}
            onPress={() => {
              openExternal(link.lanUrl!).catch(() =>
                setStatus(t("openFailed")),
              );
            }}
          >
            <Text style={{ color: "#ffffff", fontWeight: "600", fontSize: 13 }}>
              {t("openLan")}
            </Text>
          </Pressable>
        )}
      </View>
      {isWeb && expanded && link && (
        <View
          style={{
            marginTop: 6,
            borderRadius: 8,
            overflow: "hidden",
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        >
          <InlineMedia
            url={link.url}
            title={mediaDisplayName(rawPath)}
            video={!isAudio}
            zh={language === "zh"}
          />
        </View>
      )}
      {link?.warning && (
        <Text style={{ color: "#b45309", fontSize: 12 }}>{link.warning}</Text>
      )}
      {status && (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
          {status}
        </Text>
      )}
    </View>
  );
}

function ChatMediaCard({
  agentId,
  item,
  theme,
}: PluginTimelineItemProps<ChatMediaCardData>) {
  const cwd = useAgent(agentId, (agent) => agent.cwd);
  const deduped: Array<{ rawPath: string; resolvedPath: string }> = [];
  const seen = new Set<string>();
  for (const rawPath of item.data.paths) {
    const resolvedPath = resolveMediaPath(rawPath, cwd);
    const key = resolvedPath.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push({ rawPath, resolvedPath });
  }
  return (
    <View style={{ gap: 10 }}>
      <Markdown>{item.data.text}</Markdown>
      <View style={{ gap: 8 }}>
        {deduped.map(({ rawPath, resolvedPath }) => (
          <ChatMediaRow
            key={resolvedPath}
            rawPath={rawPath}
            resolvedPath={resolvedPath}
            theme={theme}
          />
        ))}
      </View>
    </View>
  );
}

export default function contribute(client: PluginClientContext) {
  const cleanups = [
    attachBetterPaseo(client),
    client.addFilePanel({
      id: "streaming-video",
      title: translations.message("panelTitle"),
      icon: "Film",
      files: {
        extensions: Object.keys(mediaFormats).map((ext) => ext.slice(1)),
      },
      Component: VideoPanel,
    }),
    client.addTimelineTransformer({
      id: "streaming-video-chat-card",
      query: { itemType: "assistant_message" },
      transform({ item, phase }) {
        if (phase !== "complete") return undefined;
        const paths = extractMediaPaths(item.text);
        if (paths.length === 0) return undefined;
        return {
          items: [
            {
              type: "plugin",
              kind: CHAT_MEDIA_CARD_KIND,
              version: 1,
              data: { text: item.text, paths },
            },
          ],
        };
      },
    }),
    client.addTimelineRenderer({
      kind: CHAT_MEDIA_CARD_KIND,
      version: 1,
      schema: chatMediaCardSchema,
      Component: ChatMediaCard,
    }),
  ];
  return () => {
    for (const cleanup of cleanups) {
      void cleanup();
    }
  };
}
