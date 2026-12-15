import { useMemo, useState } from "react";
import { View, Pressable } from "react-native";
import { FlatList } from "@getpaseo/plugin/client/ui";
import type { Entry } from "../shared/api";
import { Label, Bar, Btn, Note, useColors, fill, Field } from "./ui";

type Row = { key: string; label: string; depth: number; file?: Entry };
export function rowsFor(files: Entry[], closed: Set<string>, flat: boolean) {
  const rows: Row[] = [],
    seen = new Set<string>();
  for (const file of [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    const parts = file.path.split("/");
    let prefix = "",
      hidden = false;
    if (!flat)
      for (let i = 0; i < parts.length - 1; i++) {
        prefix += parts[i] + "/";
        if (!seen.has(prefix)) {
          rows.push({ key: prefix, label: parts[i], depth: i });
          seen.add(prefix);
        }
        if (closed.has(prefix)) {
          hidden = true;
          break;
        }
      }
    if (!hidden)
      rows.push({
        key: file.path,
        label: flat ? file.path : parts.at(-1)!,
        depth: flat ? 0 : parts.length - 1,
        file,
      });
  }
  return rows;
}
export function Files({
  files,
  selected,
  choose,
  stage,
}: {
  files: Entry[];
  selected?: string;
  choose: (f: Entry) => void;
  stage?: (f: Entry) => void;
}) {
  const c = useColors();
  const [filter, setFilter] = useState(""),
    [flat, setFlat] = useState(false),
    [closed, setClosed] = useState(new Set<string>());
  const rows = useMemo(
    () =>
      rowsFor(
        files.filter((f) => f.path.toLowerCase().includes(filter.toLowerCase())),
        closed,
        flat,
      ),
    [files, filter, closed, flat],
  );
  return (
    <View style={fill}>
      <Bar>
        <Label grow bold>
          文件 · {files.length}
        </Label>
        <Btn on={() => setFlat(!flat)}>{flat ? "显示树" : "平铺"}</Btn>
        <Btn
          on={() =>
            setClosed(
              closed.size
                ? new Set()
                : new Set(files.filter((f) => f.path.includes("/")).map((f) => f.path.split("/")[0] + "/")),
            )
          }
        >
          {closed.size ? "展开" : "折叠"}
        </Btn>
      </Bar>
      <Field value={filter} set={setFilter} hint="过滤路径" />
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        ListEmptyComponent={<Note>{filter ? "无匹配项" : "无文件变更"}</Note>}
        renderItem={({ item: r }) => {
          const f = r.file;
          if (!f)
            return (
              <Pressable
                onPress={() => {
                  const next = new Set(closed);
                  if (!next.delete(r.key)) next.add(r.key);
                  setClosed(next);
                }}
                style={{ paddingLeft: 8 + r.depth * 12, paddingVertical: 5 }}
              >
                <Label bold>
                  {closed.has(r.key) ? "▸" : "▾"} {r.label}
                </Label>
              </Pressable>
            );
          const conflict = ["DD", "AU", "UD", "UA", "DU", "AA", "UU"].includes(f.status);
          const inIndex = f.status[0] !== " " && f.status[0] !== "?";
          const status = f.status.trim(),
            color = status.includes("D") ? c.statusDanger : /[A?]/.test(status) ? c.statusSuccess : c.accent;
          return (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingLeft: 6 + r.depth * 12,
                backgroundColor: selected === f.path ? c.surface2 : undefined,
                borderLeftWidth: 2,
                borderColor: selected === f.path ? c.accent : "transparent",
              }}
            >
              {stage && (
                <Btn on={() => stage(f)}>
                  {conflict ? "⚠" : inIndex ? (f.status[1] === " " ? "☑" : "◩") : "☐"}
                </Btn>
              )}
              <Pressable
                onPress={() => choose(f)}
                style={{ ...fill, flexDirection: "row", paddingVertical: 6, gap: 7 }}
              >
                <Label code color={color}>
                  {status}
                </Label>
                <Label grow>{r.label}</Label>
              </Pressable>
            </View>
          );
        }}
      />
    </View>
  );
}
