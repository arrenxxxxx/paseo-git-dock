import { useLabels } from "./i18n";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { View, Text, Pressable } from "react-native";
import { FlatList, Icon } from "@getpaseo/plugin/client/ui";
import type { Arrows } from "./BlockActions";
import { Strip, Badge, Btn, Label, Note, useColors, fill, mono } from "./ui";

import { useSettings } from "@getpaseo/plugin/client";
import { defaults, diffColors, ink, themeMode, type Palette } from "./diff-colors";
import { inlineChanges, splitPatch, type Line, type Pair } from "./diff-model";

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
  const size = split ? 20 : 30;
  const width = arrows ? size * (arrows.left ? 2 : 1) : 20;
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
  const foreground = ink(background, c.foregroundMuted);
  function button(action: Arrows["right"], icon: string) {
    if (!arrows || !block) return null;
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
          backgroundColor:
            pressed || hovered ? ink(background, "#000000") + (pressed ? "33" : "1A") : "transparent",
          opacity: arrows.disabled ? 0.4 : pressed || hovered ? 1 : 0.8,
          borderRadius: 3,
        })}
      >
        <Icon name={icon} size={split ? 14 : 16} color={foreground} />
      </Pressable>
    );
  }
  return (
    <View
      style={{
        width,
        flexDirection: "row",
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

export function CodeRow({
  pair,
  colors,
  split,
  selected,
  choose,
  arrows,
}: {
  pair: Pair;
  colors: Palette;
  split: boolean;
  selected?: number[];
  choose?: (ids: number[]) => void;
  arrows?: Arrows;
}) {
  const { t } = useLabels();
  const c = useColors();
  function cell(line: Line | undefined, right: boolean) {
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
    return (
      <View
        style={{
          ...fill,
          flexDirection: "row",
          alignItems: "flex-start",
          backgroundColor: row,
          paddingVertical: 2,
        }}
      >
        <Pressable
          disabled={!choose || !line || (!add && !del)}
          accessibilityLabel={line ? t("selectDiffLine") + " " + line.id : undefined}
          onPress={() => line && choose?.([line.id])}
          style={{
            backgroundColor: active ? c.accent : undefined,
            borderLeftWidth: 3,
            borderColor: add || del ? emphasis : row,
          }}
        >
          <Text
            style={{
              fontFamily: mono,
              fontSize: 12,
              lineHeight: 20,
              width: split ? 52 : 83,
              color: active
                ? c.accentForeground
                : ink(row, add ? c.statusSuccess : del ? c.statusDanger : c.foregroundMuted),
              textAlign: "right",
              paddingRight: 7,
            }}
          >
            {line
              ? (split ? (right ? line.b : line.a) : [line.a ?? "", line.b ?? ""].join(" ")) + " " + line.kind
              : ""}
          </Text>
        </Pressable>
        <Text
          selectable
          style={{
            fontFamily: mono,
            fontSize: 13,
            lineHeight: 20,
            flex: 1,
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
    <View style={{ flexDirection: "row", direction: "ltr" }}>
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
  path,
  controls,
  status,
  narrow,
  apply,
  indexed,
  arrows,
}: {
  text: string;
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
  const c = useColors(),
    [inline, toggle] = useState(false),
    [pos, setPos] = useState(0);
  const split = !inline && !narrow;
  const settings = useSettings(diffColors);
  const saved = settings.status === "ready" ? settings.values : undefined;
  const colors = (saved ?? defaults)[themeMode(c.surface0, saved?.mode)];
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
  return (
    <View style={{ ...fill, margin: narrow ? 5 : 12 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          paddingHorizontal: 5,
          paddingBottom: 9,
        }}
      >
        <View style={fill}>
          {path.includes("/") && (
            <Label code color={c.foregroundMuted}>
              {path.slice(0, path.lastIndexOf("/") + 1)}
            </Label>
          )}
          <Label title bold>
            {path.slice(path.lastIndexOf("/") + 1)}
          </Label>
        </View>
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
            {!narrow && (
              <View
                style={{ width: 48, height: 6, overflow: "hidden", borderRadius: 3, flexDirection: "row" }}
              >
                <View style={{ flex: added, backgroundColor: c.statusSuccess }} />
                <View style={{ flex: deleted, backgroundColor: c.statusDanger }} />
              </View>
            )}
          </View>
        )}
      </View>
      <View
        style={{
          ...fill,
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: 13,
          overflow: "hidden",
          backgroundColor: colors.unchanged,
        }}
      >
        {(controls || hunks.length > 1 || !narrow) && (
          <Strip>
            {controls}
            {hunks.length > 1 && (
              <>
                <Btn on={() => setPos(Math.max(0, pos - 1))}>↑</Btn>
                <Label>
                  {pos + 1}/{hunks.length}
                </Label>
                <Btn on={() => setPos(Math.min(hunks.length - 1, pos + 1))}>↓</Btn>
              </>
            )}
            {!narrow && (
              <View style={{ flexDirection: "row", backgroundColor: c.input, borderRadius: 9, padding: 2 }}>
                <Btn
                  icon="Rows2"
                  active={!split}
                  on={() => {
                    toggle(true);
                    setPos(0);
                  }}
                >
                  {t("unified")}
                </Btn>
                <Btn
                  icon="Columns2"
                  active={split}
                  on={() => {
                    toggle(false);
                    setPos(0);
                  }}
                >
                  {t("sideBySide")}
                </Btn>
              </View>
            )}
          </Strip>
        )}
        {(apply || split || arrows) && (
          <Strip>
            {arrows?.left && <Label color={c.statusSuccess}>← {t(arrows.left)} </Label>}
            {arrows && (
              <Label color={arrows.right === "overwriteBlock" ? c.statusDanger : c.link}>
                → {t(arrows.right)}
              </Label>
            )}
            {apply && (
              <>
                <Label color={c.foregroundMuted}>
                  {selected.length
                    ? t("selected") + " " + selected.length + " " + t("lines")
                    : t("selectLineNumbers")}
                </Label>
                {!!selected.length && (
                  <>
                    <Btn active on={() => apply(selected, false)}>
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
            {split && (
              <Btn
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
          </Strip>
        )}
        <FlatList
          key={String(start)}
          data={start ? rows.slice(start) : rows}
          keyExtractor={(_, i) => String(i)}
          ListEmptyComponent={<Note>{t("noTextDifferences")}</Note>}
          renderItem={({ item, index }) =>
            item.header ? (
              <View
                style={{
                  backgroundColor: c.input,
                  paddingHorizontal: 12,
                  flexDirection: "row",
                  alignItems: "center",
                  minHeight: 30,
                }}
              >
                <Label grow code color={c.link}>
                  {item.header}
                </Label>
                {apply && item.header.startsWith("@@") && (
                  <Btn
                    on={() => {
                      const offset = index + start;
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
                colors={colors}
                split={split}
                selected={selected}
                choose={apply ? choose : undefined}
                arrows={arrows}
              />
            )
          }
        />
      </View>
    </View>
  );
}
