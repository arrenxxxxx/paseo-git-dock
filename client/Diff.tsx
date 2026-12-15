import { useMemo, useState } from "react";
import { View, Text } from "react-native";
import { FlatList } from "@getpaseo/plugin/client/ui";
import { Bar, Btn, Label, Note, useColors, fill, mono } from "./ui";

type Line = { a?: number; b?: number; text: string; kind: string };
type Pair = { left?: Line; right?: Line; header?: string };
export function splitPatch(patch: string, split: boolean) {
  const rows: Pair[] = [],
    removed: Line[] = [],
    added: Line[] = [];
  let a = 0,
    b = 0,
    within = false;
  function flush() {
    for (let i = 0; i < Math.max(removed.length, added.length); i++)
      rows.push({ left: removed[i], right: added[i] });
    removed.length = added.length = 0;
  }
  for (const line of patch.split("\n")) {
    const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(line);
    if (m) {
      flush();
      a = Number(m[1]);
      b = Number(m[2]);
      within = true;
      rows.push({ header: line });
      continue;
    }
    if (!within) {
      if (/^(Binary|old mode|new mode|new file mode|deleted file mode)/.test(line))
        rows.push({ header: line });
      continue;
    }
    if (!line) continue;
    const kind = line[0],
      x = { kind, text: line.slice(1), a: kind === "+" ? undefined : a++, b: kind === "-" ? undefined : b++ };
    if (kind === "\\") {
      a--;
      b--;
      flush();
      rows.push({ header: line });
      continue;
    }
    if (!split) rows.push({ left: x });
    else if (kind === "-") removed.push(x);
    else if (kind === "+") added.push(x);
    else {
      flush();
      rows.push({ left: x, right: x });
    }
  }
  flush();
  return rows;
}
export function Diff({ text, path, narrow }: { text: string; path: string; narrow: boolean }) {
  const c = useColors(),
    [inline, toggle] = useState(false),
    [pos, setPos] = useState(0);
  const split = !inline && !narrow;
  const rows = useMemo(() => splitPatch(text, split), [text, split]);
  const hunks = rows.flatMap((r, i) => (r.header?.startsWith("@@") ? [i] : []));
  function cell(x: Line | undefined, right: boolean) {
    const add = x?.kind === "+",
      del = x?.kind === "-";
    return (
      <View
        style={{
          ...fill,
          flexDirection: "row",
          alignItems: "flex-start",
          backgroundColor: add ? c.statusSuccess : del ? c.statusDanger : undefined,
          borderRightWidth: 1,
          borderColor: c.border,
        }}
      >
        <View
          style={{
            ...fill,
            flexDirection: "row",
            backgroundColor: x ? c.surface0 : c.surface2,
            opacity: add || del ? 0.9 : 1,
            paddingVertical: 1,
          }}
        >
          <Text
            style={{
              fontFamily: mono,
              fontSize: 12,
              width: split ? 50 : 86,
              color: add ? c.statusSuccess : del ? c.statusDanger : c.foregroundMuted,
              textAlign: "right",
              paddingRight: 7,
            }}
          >
            {x ? (split ? (right ? x.b : x.a) : [x.a ?? "", x.b ?? ""].join(" ")) + " " + x.kind : ""}
          </Text>
          <Text selectable style={{ fontFamily: mono, fontSize: 12, flex: 1, color: c.foreground }}>
            {x?.text.replaceAll("\t", "    ") || " "}
          </Text>
        </View>
      </View>
    );
  }
  const start = hunks[pos] ?? 0;
  return (
    <View style={fill}>
      <Bar>
        <Label grow bold>
          {path}
        </Label>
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
          <Btn
            on={() => {
              toggle(!inline);
              setPos(0);
            }}
          >
            {split ? "统一视图" : "并排视图"}
          </Btn>
        )}
      </Bar>
      <FlatList
        key={String(start)}
        data={start ? rows.slice(start) : rows}
        keyExtractor={(_, i) => String(i)}
        ListEmptyComponent={<Note>没有可显示的文本差异</Note>}
        renderItem={({ item }) =>
          item.header ? (
            <View style={{ backgroundColor: c.surface2, padding: 5 }}>
              <Label code color={c.foregroundMuted}>
                {item.header}
              </Label>
            </View>
          ) : (
            <View style={{ flexDirection: "row" }}>
              {cell(item.left, false)}
              {split && cell(item.right, true)}
            </View>
          )
        }
      />
    </View>
  );
}
