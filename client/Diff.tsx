import { useLabels } from "./i18n";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform, View, Text, Pressable, type ViewStyle, type FlatList as NativeList } from "react-native";
import { useSettings } from "@getpaseo/plugin/client";
import { FlatList, Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import type { Arrows } from "./BlockActions";
import { Bar, Strip, Badge, Btn, Divider, Label, Note, Theme, useColors, fill, mono, pathWrap } from "./ui";

import { diffColors, ink, type Palette } from "./diff-colors";
import { inlineChanges, splitPatch, withContext, type Line, type Pair } from "./diff-model";

function bridgeWidth(split: boolean, arrows?: Arrows) {
  const size = split ? 20 : 26;
  return arrows ? 4 + size + (arrows.left ? size + 3 : 0) : split ? 20 : 0;
}

function Bridge({
  pair,
  colors,
  arrows,
  split,
}: {
  pair: Pair;
  colors: Palette;
  arrows?: Arrows;
  split: boolean;
}) {
  const { t } = useLabels();
  const c = useColors();
  const size = split ? 20 : 26;
  const width = bridgeWidth(split, arrows);
  const { left, right, block } = pair;
  // The first row and continuations share the same band, even when code wraps.
  const context = !split || left?.kind === " ";
  const background = context
    ? colors.unchanged
    : !left
      ? colors.added
      : !right
        ? colors.deleted
        : colors.connector;
  function button(action: Arrows["right"], icon: string) {
    if (!arrows || !block) return null;
    const tone =
      action === "overwriteBlock" ? c.statusDanger : action === "stageBlock" ? c.statusSuccess : c.link;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(action)}
        disabled={arrows.disabled}
        onPress={() => arrows.press(action, block)}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
          width: size,
          height: size,
          justifyContent: "center",
          alignItems: "center",
          borderWidth: 1,
          borderColor: pressed || hovered ? tone : c.controlBorder,
          backgroundColor: pressed || hovered ? c.surface2 : c.control,
          opacity: arrows.disabled ? 0.45 : 1,
          borderRadius: 4,
        })}
      >
        <Icon name={icon} size={split ? 14 : 16} color={tone} />
      </Pressable>
    );
  }
  return (
    <View
      style={{
        width,
        flexDirection: "row",
        justifyContent: "center",
        gap: 3,
        paddingTop: split ? 2 : 0,
        backgroundColor: background,
        borderLeftWidth: split && context ? 1 : 0,
        borderRightWidth: split && context ? 1 : 0,
        borderColor: colors.modified,
      }}
    >
      {arrows?.left && button(arrows.left, "ArrowLeft")}
      {arrows && button(arrows.right, "ArrowRight")}
    </View>
  );
}

// Highlight common tokens only. Keep long/minified lines cheap and preserve every character.
const token =
  /(\/\/.*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\b(import|from|type|const|let|var|export|class|function|return|if|else|async|await|new|interface|private|public|void|static|for|while|true|false|null|def|package|using|func|fn|int|string|boolean|number)\b|\b(\w+)(?=\()|\b(\d+)\b/g;
function tokens(text: string, c: ReturnType<typeof useColors>, background: string) {
  if (text.length > 512) return text;
  const parts: ReactNode[] = [];
  let end = 0;
  for (const match of text.matchAll(token)) {
    const [word, quoted, keyword, call] = match;
    const tone = quoted
      ? word.startsWith("//")
        ? c.foregroundMuted
        : c.statusSuccess
      : keyword
        ? c.violet
        : call
          ? c.link
          : c.statusWarning;
    parts.push(
      text.slice(end, match.index),
      <Text key={match.index} style={{ color: ink(background, tone) }}>
        {word}
      </Text>,
    );
    end = match.index + word.length;
  }
  return end ? [...parts, text.slice(end)] : text;
}

export function CodeRow({
  pair,
  colors,
  split,
  selected,
  choose,
  arrows,
  highlight,
  columns,
}: {
  columns?: { pinned?: ViewStyle; left: number; right: number; measure: (side: "left" | "right", width: number) => void };
  highlight?: boolean;
  pair: Pair;
  colors: Palette;
  split: boolean;
  selected?: number[];
  choose?: (ids: number[]) => void;
  arrows?: Arrows;
}) {
  const { t } = useLabels();
  const { colors: c, fontSize } = useContext(Theme);
  const size = fontSize?.code ?? 13;
  const lineHeight = Math.max(20, Math.ceil(size * 1.5));
  function cell(line: Line | undefined, right: boolean) {
    const side = right ? "right" : "left";
    const add = line?.kind === "+",
      del = line?.kind === "-";
    const row =
      line?.peer !== undefined
        ? colors.modified
        : add
          ? colors.added
          : del
            ? colors.deleted
            : colors.unchanged;
    const emphasis = add ? colors.inlineAdded : colors.inlineDeleted;
    const active = line && selected?.includes(line.id);
    const spans =
      line?.peer !== undefined
        ? inlineChanges(line.text, line.peer)
        : [{ text: line?.text ?? "", changed: false }];
    const foreground = ink(row, c.foreground);
    const numbers = split ? [right ? line?.b : line?.a] : [line?.a, line?.b];
    const gutter = active
      ? c.accentForeground
      : ink(row, add ? c.statusSuccess : del ? c.statusDanger : c.foregroundMuted);
    const numberStyle = { fontFamily: mono, fontSize: size - 1, lineHeight, color: gutter };
    return (
      <View
        style={{
          ...fill,
          minWidth: columns?.pinned ? 0 : columns?.[side] ?? 0,
          overflow: columns?.pinned ? "hidden" : "visible",
          flexDirection: "row",
          alignItems: "flex-start",
          backgroundColor: row,
          paddingVertical: 2,
        }}
      >
        <Pressable
          accessibilityRole={choose && (add || del) ? "checkbox" : undefined}
          accessibilityState={choose && (add || del) ? { checked: !!active } : undefined}
          disabled={!choose || !line || (!add && !del)}
          accessibilityLabel={line ? t("selectDiffLine") + " " + line.id : undefined}
          onPress={() => line && choose?.([line.id])}
          style={{
            flexDirection: "row",
            backgroundColor: active ? c.accent : columns?.pinned ? row : undefined,
            zIndex: columns?.pinned ? 1 : undefined,
            borderLeftWidth: 3,
            borderColor: add || del ? emphasis : row,
          }}
        >
          {numbers.map((n, i) => (
            <Text
              key={i}
              style={{
                ...numberStyle,
                minWidth: Math.ceil(size * (split ? 2.9 : 2.6)),
                textAlign: "right",
                paddingRight: 5,
              }}
            >
              {n ?? ""}
            </Text>
          ))}
          <Text style={{ ...numberStyle, width: Math.ceil(size * 1.4), textAlign: "center" }}>
            {line?.kind ?? ""}
          </Text>
        </Pressable>
        <Text
          key={columns ? "single" : "wrapped"}
          selectable
          onLayout={
            columns &&
            (({ nativeEvent: { layout } }) => {
              // Include the actual gutter, tab expansion and fallback fonts in the scroll extent.
              columns.measure(side, Math.ceil(layout.x + layout.width));
            })
          }
          style={{
            ...(columns?.pinned && {
              whiteSpace: "pre",
              transform: "translateX(var(--diff-offset, 0px))",
            }),
            fontFamily: mono,
            fontSize: size,
            lineHeight,
            flexGrow: columns ? 0 : 1,
            flexBasis: columns ? "auto" : 0,
            flexShrink: 0,
            // Let long unbroken values shrink to the code column before wrapping.
            minWidth: 0,
            paddingHorizontal: 5,
            color: foreground,
          }}
        >
          {line?.text
            ? spans.map((span, i) =>
                span.changed ? (
                  <Text key={i} style={{ backgroundColor: emphasis, color: ink(emphasis, c.foreground) }}>
                    {span.text.replaceAll("\t", "    ")}
                  </Text>
                ) : highlight ? (
                  tokens(span.text.replaceAll("\t", "    "), c, row)
                ) : (
                  span.text.replaceAll("\t", "    ")
                ),
              )
            : " "}
        </Text>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", direction: "ltr", ...columns?.pinned }}>
      {!split && arrows && <Bridge pair={pair} colors={colors} arrows={arrows} split={false} />}
      {cell(pair.left, false)}
      {split && (
        <>
          <Bridge pair={pair} colors={colors} arrows={arrows} split />
          {cell(pair.right, true)}
        </>
      )}
    </View>
  );
}

export function Diff({
  text,
  base,
  path,
  controls,
  status,
  narrow,
  apply,
  indexed,
  arrows,
}: {
  text: string;
  base?: string;
  path: string;
  controls?: ReactNode;
  status?: "conflict" | "staged" | "unstaged";
  narrow: boolean;
  indexed?: boolean;
  arrows?: Arrows;
  apply?: (lines: number[], rollback: boolean) => void;
}) {
  const { t } = useLabels();

  const [selected, mark] = useState<number[]>([]);
  const choose = (ids: number[]) =>
    mark(
      ids.every((x) => selected.includes(x))
        ? selected.filter((x) => !ids.includes(x))
        : [...new Set([...selected, ...ids])],
    );
  const [space, ignore] = useState(false);
  const settings = useSettings(diffColors);
  const wrap = settings.status !== "ready" || settings.values.wrapLines;
  const { colors: c, spacious, fontSize } = useContext(Theme);
  const [width, setWidth] = useState(0);
  const [pos, setPos] = useState(0);
  const sideBySide = settings.status === "ready" ? settings.values.sideBySide : undefined;
  const split = !narrow && (sideBySide ?? !spacious);
  const wide = width >= (spacious ? 900 : 800) && !narrow;
  const highlight = /\.(?:[cm]?[jt]sx?|go|rs|java|kt|swift|c|cc|cpp|cs|h|py|php|json)$/i.test(path);
  const colors = c.diff;
  const rows = useMemo(() => splitPatch(text, split, space), [text, split, space]);
  const { hunks, added, deleted } = useMemo(() => {
    const hunks: number[] = [];
    let added = 0,
      deleted = 0;
    rows.forEach(({ header, left, right }, i) => {
      if (header?.startsWith("@@")) hunks.push(i);
      if (left?.kind === "-") deleted++;
      if (left?.kind === "+" || right?.kind === "+") added++;
    });
    return { hunks, added, deleted };
  }, [rows]);
  useEffect(() => {
    mark([]);
    setPos((n) => Math.min(n, Math.max(0, hunks.length - 1)));
  }, [text, hunks.length]);
  const start = hunks[pos] ?? 0;
  const [open, setOpen] = useState<Record<number, number>>({});
  useEffect(() => setOpen({}), [text, path]);
  const visible = useMemo(
    () => withContext(rows, start, base, open, split),
    [rows, start, base, open, split],
  );
  // Widths belong to the current patch and view. Remount measured rows when either changes.
  const [extent, setExtent] = useState({ rows, start, left: 0, right: 0, version: 0 });
  if (extent.rows !== rows || extent.start !== start) {
    setExtent({ rows, start, left: 0, right: 0, version: extent.version + 1 });
  }
  const bridge = bridgeWidth(split, arrows);
  const half = Math.max(0, (width - bridge) / 2);
  const minimum = split && Math.max(extent.left, extent.right) > half ? half : 0;
  // Reserve one shared scroll range for both panes. Each row stays viewport-wide.
  const fixed = Platform.OS === "web" && split && !wrap;
  const extra = Math.ceil(Math.max(0, extent.left - half, extent.right - half));
  const pinned = fixed
    ? ({ position: "sticky", left: 0, width: `calc(100% - ${extra}px)` } as unknown as ViewStyle)
    : undefined;
  const columns = wrap
    ? undefined
    : {
        pinned,
        left: split ? Math.max(minimum, extent.left) : extent.left,
        right: split ? Math.max(minimum, extent.right) : 0,
        measure(side: "left" | "right", size: number) {
          if (size > extent[side])
            setExtent((prev) =>
              prev.version === extent.version && size > prev[side] ? { ...prev, [side]: size } : prev,
            );
        },
      };
  const contentWidth = columns ? columns.left + bridge + columns.right : 0;
  // On desktop, keep both scrollbars at the viewport edges, even for very long lines.
  const scrollStyle = Platform.OS === "web" && !wrap ? { overflowX: "auto" } : {};
  const listRef = useRef<NativeList<(typeof visible)[number]>>(null);
  // Measure the separator itself so wrapped lines don't move it away from the pointer.
  type Separator = { getBoundingClientRect(): { top: number } };
  const anchor = useRef<{ id: number; top: number; node?: Separator } | null>(null);
  useLayoutEffect(() => {
    const saved = anchor.current;
    anchor.current = null;
    const scroll = listRef.current?.getScrollableNode?.();
    if (saved?.node && scroll) scroll.scrollTop += saved.node.getBoundingClientRect().top - saved.top;
  }, [open]);
  const list = (
    <FlatList
      style={{ ...fill, direction: "ltr", ...scrollStyle }}
      ref={listRef}
      contentContainerStyle={
        fixed ? ({ width: `calc(100% + ${extra}px)` } as unknown as ViewStyle) : { minWidth: contentWidth }
      }
      scrollEventThrottle={fixed ? 16 : undefined}
      onScroll={
        fixed
          ? ({ nativeEvent }) => {
              const node = listRef.current?.getScrollableNode();
              node?.style.setProperty("--diff-offset", `${-nativeEvent.contentOffset.x}px`);
            }
          : undefined
      }
      key={extent.version}
      data={visible}
      keyExtractor={(row) =>
        row.gap
          ? "gap-" + row.gap.a
          : row.header
            ? "header-" + row.offset
            : String(row.left?.id ?? row.right?.id)
      }
      ListEmptyComponent={<Note>{t("noTextDifferences")}</Note>}
      renderItem={({ item }) => {
        if (item.gap) {
          const { a, count } = item.gap;
          const level = open[a] ?? 0;
          let separator: Separator | null = null;
          const change = (next: number) => {
            if (Platform.OS === "web" && separator?.getBoundingClientRect) {
              anchor.current = { id: a, top: separator.getBoundingClientRect().top };
            }
            setOpen((prev) => ({ ...prev, [a]: next }));
          };
          const label = t("skippedLines").replace("%d", String(count));
          return (
            <View
              ref={(node) => {
                separator = node as unknown as Separator | null;
                if (separator && anchor.current?.id === a) anchor.current.node = separator;
              }}
              style={{
                backgroundColor: c.selected,
                maxWidth: width || undefined,
                ...pinned,
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "center",
                alignItems: "center",
                gap: 4,
                paddingVertical: 2,
              }}
            >
              {base === undefined ? (
                <Label color={c.link}>{label}</Label>
              ) : (
                <>
                  {count > 0 && (
                    <Btn compact color={c.link} icon="ChevronsUpDown" on={() => change(level + 1)}>
                      {label}
                    </Btn>
                  )}
                  {count > 0 && level < 2 && (
                    <Btn compact quiet on={() => change(3)}>{t("expandAll")}</Btn>
                  )}
                  {level > 0 && (
                    <Btn compact quiet icon="ChevronsDownUp" on={() => change(0)}>{t("collapse")}</Btn>
                  )}
                </>
              )}
            </View>
          );
        }
        return item.header ? (
          <View
            style={{
              backgroundColor: c.selected,
              maxWidth: width || undefined,
              ...pinned,
              paddingHorizontal: 12,
              flexDirection: "row",
              alignItems: "center",
              minHeight: 34,
            }}
          >
            <Label grow code color={c.link}>
              {item.header}
            </Label>
            {apply && item.header.startsWith("@@") && (
              <Btn
                compact
                on={() => {
                  const offset = item.offset!;
                  const ids = rows
                    .slice(offset + 1, hunks.find((h) => h > offset) ?? rows.length)
                    .flatMap((r) =>
                      [r.left, r.right].flatMap((x) => (x && ["-", "+"].includes(x.kind) ? [x.id] : [])),
                    );
                  if (ids.length) choose(ids);
                }}
              >
                {t("selectHunk")}
              </Btn>
            )}
          </View>
        ) : (
          <CodeRow
            pair={item}
            columns={columns}
            highlight={highlight}
            colors={colors}
            split={split}
            selected={selected}
            choose={apply ? choose : undefined}
            arrows={arrows}
          />
        );
      }}
    />
  );
  const tools = (
    <>
      {controls}
      {hunks.length > 1 && (
        <>
          <Btn disabled={!pos} on={() => setPos(Math.max(0, pos - 1))}>
            ↑
          </Btn>
          <Label>
            {pos + 1}/{hunks.length}
          </Label>
          <Btn disabled={pos === hunks.length - 1} on={() => setPos(Math.min(hunks.length - 1, pos + 1))}>
            ↓
          </Btn>
        </>
      )}
      {!narrow && (
        <>
          <Divider />
          {(["unified", "sideBySide"] as const).map((key, i) => (
            <Btn
              key={key}
              icon={i ? "Columns2" : "Rows2"}
              iconOnly={!spacious}
              active={split === !!i}
              disabled={settings.status !== "ready" || settings.saving}
              on={() => {
                if (settings.status !== "ready") return;
                void settings.save({ ...settings.values, sideBySide: !!i }, settings.revision);
                setPos(0);
              }}
            >
              {t(key)}
            </Btn>
          ))}
        </>
      )}
    </>
  );
  return (
    <View style={fill} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: narrow ? 8 : 14,
          minHeight: spacious ? 54 : 49,
          borderBottomWidth: 1,
          borderColor: c.border,
        }}
      >
        {!narrow && <Icon name="FileCode2" size={16} color={c.link} />}
        <Text
          selectable
          style={{
            ...pathWrap,
            flex: 1,
            minWidth: 0,
            paddingVertical: 6,
            fontFamily: mono,
            fontSize: fontSize?.code ?? 12,
            color: c.foregroundMuted,
          }}
        >
          {path.slice(0, path.lastIndexOf("/") + 1)}
          <Text style={{ color: c.foreground, fontWeight: "600" }}>{path.slice(path.lastIndexOf("/") + 1)}</Text>
        </Text>
        {status && (
          <Badge
            color={status === "conflict" ? c.statusDanger : status === "staged" ? c.statusSuccess : c.link}
          >
            {t(status)}
          </Badge>
        )}
        {added + deleted > 0 && (
          <View style={{ flexDirection: "row", direction: "ltr", alignItems: "center", gap: 7 }}>
            <Label code color={c.statusSuccess}>
              +{added}
            </Label>
            <Label code color={c.statusDanger}>
              −{deleted}
            </Label>
          </View>
        )}
        {wide && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0, flexShrink: 1, maxWidth: "65%" }}
            contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "flex-end", gap: 6 }}
          >
            {tools}
          </ScrollView>
        )}
      </View>
      <View style={{ ...fill, backgroundColor: colors.unchanged }}>
        {!wide && (controls || hunks.length > 1 || !narrow) && <Strip>{tools}</Strip>}
        <Bar wrap>
          {!selected.length && arrows?.left && <Label color={c.statusSuccess}>← {t(arrows.left)} </Label>}
          {!selected.length && arrows && (
            <Label color={arrows.right === "overwriteBlock" ? c.statusDanger : c.link}>
              → {t(arrows.right)}
            </Label>
          )}
          {!selected.length && arrows && apply && <Divider />}
          {apply && (
            <>
              <Label color={c.foregroundMuted}>
                {selected.length
                  ? t("selected") + " " + selected.length + " " + t("lines")
                  : t("selectLineNumbers")}
              </Label>
              {!!selected.length && (
                <>
                  <Btn primary on={() => apply(selected, false)}>
                    {indexed ? t("unstageSelection") : t("stageSelection")}
                  </Btn>
                  {!indexed && (
                    <Btn danger on={() => apply(selected, true)}>
                      {t("discardSelection") + "…"}
                    </Btn>
                  )}
                  <Btn on={() => mark([])}>{t("clear")}</Btn>
                </>
              )}
            </>
          )}
          <View style={{ flexGrow: 1 }} />
          <Btn
            icon="WrapText"
            active={wrap}
            disabled={settings.status !== "ready" || settings.saving}
            on={() => {
              if (settings.status === "ready") {
                void settings.save({ ...settings.values, wrapLines: !wrap }, settings.revision);
              }
            }}
          >
            {t("wrapLines")}
          </Btn>
          {split && (
            <Btn
              icon={space ? "SquareCheck" : "Square"}
              active={space}
              on={() => {
                ignore(!space);
                mark([]);
                setPos(0);
              }}
            >
              {t("ignoreWhitespace")}
            </Btn>
          )}
        </Bar>
        {settings.saveError && <Note error>{settings.saveError}</Note>}
        {Platform.OS === "web" ? (
          list
        ) : (
          <ScrollView
            horizontal
            style={{ ...fill, direction: "ltr" }}
            showsHorizontalScrollIndicator={!wrap}
            contentContainerStyle={{ width: Math.max(width, contentWidth) }}
          >
            {list}
          </ScrollView>
        )}
      </View>
    </View>
  );
}
