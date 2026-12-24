import {
  useAgent,
  useRpc,
  useSettings,
  useWorkspaceLayout,
  type PluginClientContext,
  type PluginTimelineItemProps,
} from "@getpaseo/plugin/client";
import { Markdown, Icon, SettingsSwitch, ScrollView } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { z } from "zod";
import {
  appendDiff,
  diffInput,
  parseTarget,
  chatDiff,
  chatSettings,
  source,
  splitChat,
  type Source,
} from "../shared/chat";
import { file } from "../shared/api";
import { Theme, Label, Note, Btn, Bar, fill } from "./ui";
import { useDockTheme } from "./theme";
import { useLabels, messages } from "./i18n";
import { CodeRow, Diff } from "./Diff";
import { diffColors } from "./diff-colors";
import { holdChatPosition } from "./web";
import { splitPatch } from "./diff-model";

function useRead(workspaceId: string, target: Source, path?: string) {
  const read = useRpc(chatDiff);
  return useQuery({
    queryKey: ["dock-chat", workspaceId, target, path],
    queryFn: () => read({ workspaceId, source: target, path }),
    enabled: !!workspaceId,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}
const line = {
  flexDirection: "row",
  alignItems: "center",
  paddingHorizontal: 10,
  paddingVertical: 8,
  gap: 7,
} as const;
type Scope = { workspaceId: string; target: Source; hold: () => void };
function Preview({
  workspaceId,
  target,
  path,
  width,
  narrow,
  focus,
  hold,
}: Scope & { path: string; width: number; narrow: boolean; focus: () => void }) {
  const { t } = useLabels();
  const { colors: c, spacious } = useContext(Theme);
  const prefs = useSettings(diffColors);
  const mode = prefs.status === "ready" ? prefs.values.sideBySide : undefined;
  const [wrapped, setWrap] = useState<boolean>();
  const wrap = wrapped ?? (prefs.status !== "ready" || prefs.values.wrapLines);
  const split = mode ?? (!narrow && !spacious);
  const result = useRead(workspaceId, target, path);
  const text = result.data && "text" in result.data ? result.data.text : "";
  const rows = useMemo(() => splitPatch(text, split), [text, split]);
  const starts = useMemo(
    // Keep file metadata with the first hunk. Only later @@ headers start a new page.
    () => [0, ...rows.flatMap((r, i) => (r.header?.startsWith("@@") ? [i] : [])).slice(1)],
    [rows],
  );
  const [index, move] = useState(0);
  const [remaining, expand] = useState(false);
  const [limit, setLimit] = useState(30);
  const pos = Math.min(index, starts.length - 1);
  const start = starts[pos];
  const end = remaining ? rows.length : (starts[pos + 1] ?? rows.length);
  const jump = (i: number) => {
    move(i);
    expand(false);
    setLimit(30);
  };
  const [extent, measure] = useState(0);
  const columns = wrap
    ? undefined
    : {
        left: Math.max(extent, split ? (width - 22) / 2 : width - 2),
        right: Math.max(extent, (width - 22) / 2),
        measure: (_: string, size: number) => {
          if (size > extent) measure((old) => Math.max(old, size));
        },
      };
  if (result.error) return <Note error>{result.error.message}</Note>;
  if (!result.data) return <Note>{t("loadingDiff")}</Note>;
  if (!rows.length) return <Note>{t("noTextDifferences")}</Note>;
  const highlight = /\.(?:[cm]?[jt]sx?|go|rs|java|kt|swift|c|cc|cpp|cs|h|py|php|json)$/i.test(path);
  const body = (
    <View
      style={{
        backgroundColor: c.diff.unchanged,
        width: columns ? columns.left + (split ? 20 + columns.right : 0) : undefined,
      }}
    >
      {rows.slice(start, Math.min(end, start + limit)).map((pair, i) =>
        pair.header ? (
          <View
            key={start + i}
            style={{ ...line, paddingVertical: 5, backgroundColor: c.surface1, maxWidth: width || undefined }}
          >
            <Icon name="GitCompare" size={13} color={c.foregroundMuted} />
            <Label grow code color={c.foregroundMuted}>
              {pair.header}
            </Label>
          </View>
        ) : (
          <CodeRow
            key={start + i}
            pair={pair}
            colors={c.diff}
            split={split}
            columns={columns}
            highlight={highlight}
          />
        ),
      )}
    </View>
  );
  return (
    <>
      <View
        style={{
          ...line,
          flexWrap: "wrap",
          paddingVertical: 5,
          gap: 4,
          borderTopWidth: 1,
          borderBottomWidth: 1,
          borderColor: c.border,
        }}
      >
        <View style={{ flexDirection: "row", padding: 2, borderRadius: 6, backgroundColor: c.surface1 }}>
          {(["unified", "sideBySide"] as const).map((key, i) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={t(key)}
              accessibilityState={{ selected: split === !!i }}
              disabled={prefs.status !== "ready" || prefs.saving}
              onPress={() => {
                if (prefs.status !== "ready") return;
                void prefs.save({ ...prefs.values, sideBySide: !!i }, prefs.revision);
                measure(0);
              }}
              style={{
                ...line,
                gap: 4,
                paddingHorizontal: 7,
                paddingVertical: 4,
                borderRadius: 4,
                backgroundColor: split === !!i ? c.control : undefined,
              }}
            >
              <Icon
                name={i ? "Columns2" : "Rows2"}
                size={14}
                color={split === !!i ? c.link : c.foregroundMuted}
              />
              {width > 470 && <Label color={split === !!i ? c.link : c.foregroundMuted}>{t(key)}</Label>}
            </Pressable>
          ))}
        </View>
        <Btn compact iconOnly icon="WrapText" active={wrap} on={() => setWrap(!wrap)}>
          {t("wrapLines")}
        </Btn>
        <View style={fill} />
        <Label code color={c.foregroundMuted}>
          {pos + 1 + " / " + starts.length}
        </Label>
        <Btn compact iconOnly icon="ChevronUp" disabled={!pos} on={() => jump(pos - 1)}>
          {t("chatPrev")}
        </Btn>
        <Btn
          compact
          iconOnly
          icon="ChevronDown"
          disabled={pos + 1 === starts.length}
          on={() => jump(pos + 1)}
        >
          {t("chatNext")}
        </Btn>
        <Btn compact iconOnly icon="Maximize2" on={focus}>
          {t("showDiff")}
        </Btn>
      </View>
      {wrap ? (
        body
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator>
          {body}
        </ScrollView>
      )}
      {end - start > limit ? (
        <Btn
          compact
          on={() => {
            hold();
            setLimit(limit + 60);
          }}
        >
          {t("loadMore")} · {end - start - limit}
        </Btn>
      ) : (
        pos + 1 < starts.length && (
          <Pressable
            style={{ ...line, justifyContent: "center" }}
            onPress={() => {
              if (!remaining) hold();
              expand(!remaining);
              setLimit(30);
            }}
          >
            <Icon size={13} name={remaining ? "ChevronUp" : "ChevronDown"} color={c.link} />
            <Label color={c.link}>
              {remaining ? t("collapse") : t("chatRemaining") + " · " + (starts.length - pos - 1)}
            </Label>
          </Pressable>
        )
      )}
    </>
  );
}

function CardBody({
  workspaceId,
  target,
  narrow,
  width,
  expanded,
  hold,
}: Scope & { narrow: boolean; width: number; expanded: boolean }) {
  const { t } = useLabels();
  const { colors: c } = useContext(Theme);
  const panels = useWorkspaceLayout(workspaceId);
  const result = useRead(workspaceId, target);
  const [chosen, setOpen] = useState<string[]>();
  const [limit, setLimit] = useState(20);
  if (result.error) return <Note error>{result.error.message}</Note>;
  const files = result.data && "files" in result.data ? result.data.files : [];
  const focus =
    files.find((f) => f.path === target.paths?.[0]) ?? files.find((f) => f.status === "M") ?? files[0];
  const open = chosen ?? (files.length <= 5 && focus ? [focus.path] : []);
  const added = files.reduce((n, f) => n + (f.added ?? 0), 0);
  const deleted = files.reduce((n, f) => n + (f.deleted ?? 0), 0);
  const unknown = files.filter((f) => f.added === null).length;
  const openDock = () => {
    if (!result.data || !("files" in result.data)) return;
    const { from, to } = result.data;
    panels.open({
      panelId: "dock",
      params: {
        repo: target.repo ?? ".",
        ...("patchFile" in target ? {} : { path: open[0] ?? focus.path }),
        ...("target" in target ? { side: target.target } : {}),
        ...(from && { from }),
        ...(to && { to }),
      },
    });
  };
  const openFile = (path: string) =>
    panels.open({ panelId: "chat-file", params: { target: JSON.stringify(target), path } });
  return (
    <>
      <View style={{ ...line, flexWrap: "wrap", paddingTop: 0 }}>
        <Label color={c.foregroundMuted}>
          {result.isFetching
            ? t("loading")
            : files.length
              ? t("filesCount") + " " + files.length
              : t("noChangedFiles")}
        </Label>
        {files.length > unknown && (
          <>
            <Label code color={c.statusSuccess}>
              +{added}
            </Label>
            <Label code color={c.statusDanger}>
              −{deleted}
            </Label>
            {width > 430 && added + deleted > 0 && (
              <View style={{ flexDirection: "row", gap: 2 }}>
                {Array.from({ length: 8 }, (_, i) => (
                  <View
                    key={i}
                    style={{
                      width: 5,
                      height: 6,
                      borderRadius: 1,
                      backgroundColor:
                        i < Math.round((8 * added) / (added + deleted)) ? c.statusSuccess : c.statusDanger,
                    }}
                  />
                ))}
              </View>
            )}
          </>
        )}
        {unknown > 0 && <Label color={c.foregroundMuted}>{t("chatUncounted") + " · " + unknown}</Label>}
        <View style={fill} />
        {width > 520 && <Label color={c.foregroundMuted}>{t("chatReadonly")}</Label>}
        <Btn
          compact
          iconOnly
          icon="RefreshCw"
          disabled={result.isFetching}
          on={() => {
            setOpen(undefined);
            void result.refetch();
          }}
        >
          {t("refresh")}
        </Btn>
      </View>
      {expanded && (
        <>
          {files.slice(0, limit).map(({ path, added, deleted, status }) => {
            const show = open.includes(path);
            const toggleFile = () => {
              if (!show) hold();
              setOpen(show ? open.filter((p) => p !== path) : [path, ...open]);
            };
            const slash = path.lastIndexOf("/");
            const add = status === "A" || status === "?";
            const del = status === "D";
            return (
              <View key={path} style={{ borderTopWidth: 1, borderColor: c.border }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={path}
                  accessibilityState={{ expanded: show }}
                  style={{
                    ...line,
                    backgroundColor: show ? c.surface1 : c.surface0,
                    borderLeftWidth: 3,
                    borderLeftColor: show ? c.link : "transparent",
                  }}
                  onPress={toggleFile}
                >
                  <Icon name={show ? "ChevronDown" : "ChevronRight"} size={14} color={c.foregroundMuted} />
                  <View
                    style={{
                      width: 19,
                      height: 19,
                      borderRadius: 4,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: add ? c.diff.added : del ? c.diff.deleted : c.diff.modified,
                    }}
                  >
                    <Label code bold color={add ? c.statusSuccess : del ? c.statusDanger : c.link}>
                      {status}
                    </Label>
                  </View>
                  <View
                    style={{
                      flex: 1,
                      minWidth: 0,
                      flexDirection: width > 550 ? "row" : "column",
                      gap: 4,
                      alignItems: width > 550 ? "center" : "flex-start",
                    }}
                  >
                    <View style={{ maxWidth: width > 550 && slash >= 0 ? "75%" : "100%" }}>
                      <Label code bold>
                        {path.slice(slash + 1)}
                      </Label>
                    </View>
                    {slash >= 0 && (
                      <Label grow={width > 550} color={c.foregroundMuted}>
                        {path.slice(0, slash)}
                      </Label>
                    )}
                  </View>
                  {added !== null && (
                    <Label code color={c.statusSuccess}>
                      +{added}
                    </Label>
                  )}
                  {deleted !== null && (
                    <Label code color={c.statusDanger}>
                      −{deleted}
                    </Label>
                  )}
                </Pressable>
                {show && (
                  <>
                    <Preview
                      {...{ workspaceId, target, path, narrow, width, hold }}
                      focus={() => openFile(path)}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t("collapse") + " " + path}
                      onPress={toggleFile}
                      style={{ ...line, justifyContent: "center", borderTopWidth: 1, borderColor: c.border }}
                    >
                      <Icon name="ChevronsUp" size={15} color={c.link} />
                      <Label color={c.link}>{t("collapse")}</Label>
                      <View style={{ maxWidth: "65%" }}>
                        <Label code color={c.foregroundMuted}>
                          {path.slice(slash + 1)}
                        </Label>
                      </View>
                    </Pressable>
                  </>
                )}
              </View>
            );
          })}
          {files.length > limit && (
            <Btn
              on={() => {
                hold();
                setLimit(limit + 20);
              }}
            >
              {t("loadMore")}
            </Btn>
          )}
          {focus && (
            <View style={{ ...line, borderTopWidth: 1, borderColor: c.border }}>
              <Label grow color={c.foregroundMuted}>
                {t("filesCount") + " " + files.length}
              </Label>
              <Pressable style={{ flexDirection: "row", gap: 5, alignItems: "center" }} onPress={openDock}>
                <Label bold color={c.link}>
                  {t("chatOpen")}
                </Label>
                <Icon name="ExternalLink" size={14} color={c.link} />
              </Pressable>
            </View>
          )}
        </>
      )}
    </>
  );
}
function Chat({ agentId, item, theme: host, layout }: PluginTimelineItemProps<Source>) {
  const theme = useDockTheme(host);
  const { t } = useLabels();
  const workspaceId = useAgent(agentId, (a) => a.workspaceId);
  const [width, resize] = useState(0);
  const [open, toggle] = useState(true);
  const card = useRef<View>(null);
  const cancel = useRef<ReturnType<typeof holdChatPosition>>(undefined);
  useEffect(() => () => cancel.current?.(), []);
  const hold = () => {
    cancel.current?.();
    cancel.current = holdChatPosition(card.current);
  };
  const target = item.data;
  const title =
    "commit" in target
      ? target.commit.slice(0, 10)
      : "from" in target
        ? target.from.slice(0, 8) + " → " + target.to.slice(0, 8)
        : t("chatLive") +
          " · " +
          ("patchFile" in target
            ? target.patchFile
            : target.target === "staged"
              ? t("staged")
              : t("changes"));
  const c = theme.colors;
  return (
    <Theme.Provider value={theme}>
      <View
        ref={card}
        onLayout={(e) => resize(e.nativeEvent.layout.width)}
        style={{
          borderRadius: 10,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.surface0,
          overflow: "hidden",
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          style={line}
          onPress={() => {
            if (!open) hold();
            toggle(!open);
          }}
        >
          <Icon name="GitBranch" color={c.link} size={16} />
          <Label bold>Git Dock</Label>
          <Label grow color={c.foregroundMuted}>
            {target.repo && target.repo !== "." ? target.repo : ""}
          </Label>
          <View
            style={{
              maxWidth: "55%",
              borderRadius: 5,
              borderWidth: 1,
              borderColor: c.border,
              paddingHorizontal: 6,
              paddingVertical: 2,
              backgroundColor: c.control,
            }}
          >
            <Label code color={c.link}>
              {title}
            </Label>
          </View>
          <Icon name={open ? "ChevronUp" : "ChevronDown"} size={16} color={c.foregroundMuted} />
        </Pressable>
        {workspaceId ? (
          <CardBody
            hold={hold}
            expanded={open}
            width={width}
            key={JSON.stringify([workspaceId, target])}
            workspaceId={workspaceId}
            target={target}
            narrow={layout.compact || width < 700}
          />
        ) : (
          <Note>{t("cannotLoadDiff")}</Note>
        )}
      </View>
    </Theme.Provider>
  );
}
export function registerChat(client: PluginClientContext) {
  client.addSlashCommand({
    name: "git-diff",
    description: messages.message("showDiff"),
    argumentHint: "[staged | SHA | JSON]",
    context: "agent",
    async onSubmit({ args, agent, rpc }) {
      const arg = args.trim();
      const input = arg.startsWith("{")
        ? JSON.parse(arg)
        : !arg || arg === "staged" || arg === "uncommitted"
          ? { target: arg || "uncommitted" }
          : { commit: arg };
      const result = parseTarget(diffInput.parse(input));
      if (!result.success) throw Error("/git-diff [staged | SHA | JSON]");
      await rpc(appendDiff, { agentId: agent.id, source: result.data });
    },
  });
  client.addSettingsScreen({
    id: "chat-diff",
    title: messages.message("chatDiff"),
    icon: "GitCompare",
    Component: ({ theme }) => {
      const settings = useSettings(chatSettings);
      const { t } = useLabels();
      return (
        <Theme.Provider value={useDockTheme(theme)}>
          <SettingsSwitch
            label={t("chatDiff")}
            hint={t("chatHint")}
            disabled={settings.status !== "ready"}
            value={settings.status === "ready" && settings.values.enabled}
            onValueChange={(enabled) => {
              if (settings.status === "ready") void settings.save({ enabled }, settings.revision);
            }}
          />

          {settings.saveError && <Note error>{settings.saveError}</Note>}
        </Theme.Provider>
      );
    },
  });
  client.addTimelineTransformer({
    id: "dock-chat",
    query: { itemType: "assistant_message" },
    // Paseo projects the live head as streaming even after a fence closes.
    transform: ({ item }) => splitChat(item.text),
  });
  client.addTimelineRenderer({
    kind: "dock-text",
    version: 1,
    schema: z.object({ text: z.string() }),
    Component: ({ item }) => <Markdown>{item.data.text}</Markdown>,
  });
  client.addTimelineRenderer({ kind: "dock-diff", version: 1, schema: source, Component: Chat });
  client.addWorkspacePanel({
    id: "chat-file",
    title: "Git Dock Diff",
    icon: "GitCompare",
    locations: ["workspace"],
    params: z.object({ target: z.string(), path: file }),
    identity: (p) => JSON.stringify(p),
    Component: ({ workspaceId, params, theme, layout }) => {
      const [width, resize] = useState(0);
      const target = source.parse(JSON.parse(params.target));
      const result = useRead(workspaceId, target, params.path);
      const { t } = useLabels();
      return (
        <Theme.Provider value={useDockTheme(theme)}>
          <View style={fill} onLayout={(e) => resize(e.nativeEvent.layout.width)}>
            <Bar>
              <Label grow code>
                {params.path}
              </Label>
              <Btn compact disabled={result.isFetching} on={() => void result.refetch()}>
                {t("refresh")}
              </Btn>
            </Bar>
            {result.error ? (
              <Note error>{result.error.message}</Note>
            ) : result.data && "text" in result.data ? (
              <Diff text={result.data.text} path={params.path} narrow={layout.compact || width < 700} />
            ) : (
              <Note>{t("loadingDiff")}</Note>
            )}
          </View>
        </Theme.Provider>
      );
    },
  });
}
