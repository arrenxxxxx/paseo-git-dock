import { useLabels } from "./i18n";
import { useState } from "react";
import { View, Pressable, Text } from "react-native";
import { FlatList } from "@getpaseo/plugin/client/ui";
import { Bar, Btn, Label, Field, Note, useColors, fill, mono } from "./ui";
function Graph({ line }: { line: string }) {
  const c = useColors();
  const colors = [c.accent, c.statusSuccess, c.statusWarning, c.foregroundMuted];
  return (
    <View style={{ flexDirection: "row", height: 22, alignItems: "center" }}>
      {Array.from(line, (char, i) => {
        const color = colors[Math.floor(i / 2) % colors.length];
        if (char === " ") return <View key={i} style={{ width: 9 }} />;
        if (char === "*")
          return (
            <View
              key={i}
              style={{
                width: 9,
                height: 22,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <View style={{ width: 2, height: 22, backgroundColor: color }} />
              <View
                style={{
                  position: "absolute",
                  width: 9,
                  height: 9,
                  borderRadius: 5,
                  backgroundColor: color,
                }}
              />
            </View>
          );
        if ("|/\\".includes(char))
          return (
            <View key={i} style={{ width: 9, alignItems: "center" }}>
              <View
                style={{
                  width: 2,
                  height: char === "|" ? 22 : 29,
                  backgroundColor: color,
                  transform: [
                    {
                      rotate: char === "|" ? "0deg" : char === "/" ? "39deg" : "-39deg",
                    },
                  ],
                }}
              />
            </View>
          );
        return (
          <Text key={i} style={{ color, fontFamily: mono, width: 9 }}>
            {char}
          </Text>
        );
      })}
    </View>
  );
}
export function Log({
  raw,
  hash,
  select,
  menu,
  more,
  limit,
}: {
  raw: string;
  hash?: string;
  select: (id: string) => void;
  menu?: (id: string) => void;
  more?: () => void;
  limit: number;
}) {
  const { t } = useLabels();

  const c = useColors(),
    [filter, set] = useState("");
  const lines = raw
    .trimEnd()
    .split("\n")
    .filter((l) => l && l.toLowerCase().includes(filter.toLowerCase()));
  return (
    <View style={fill}>
      <Field value={filter} set={set} hint={t("searchLoadedCommitsAuthorsBranches")} />
      <FlatList
        data={lines}
        keyExtractor={(_, i) => String(i)}
        ListEmptyComponent={<Note>{t("noMatchingCommits")}</Note>}
        renderItem={({ item }) => {
          const [graph, id, date, author, refs, ...subject] = item.split("\x1f");
          return (
            <Pressable
              {...(menu && id
                ? {
                    onContextMenu: (e: React.MouseEvent) => {
                      e.preventDefault();
                      menu(id);
                    },
                    onLongPress: () => menu(id),
                  }
                : {})}
              disabled={!id}
              onPress={() => select(id)}
              style={{
                flexDirection: "row",
                gap: 8,
                alignItems: "center",
                paddingHorizontal: 8,
                minHeight: 22,
                backgroundColor: id && id === hash ? c.surface2 : undefined,
              }}
            >
              <Graph line={graph} />
              {id && (
                <>
                  <Label grow>
                    {refs && <Label color={c.statusSuccess}>{refs} </Label>}
                    {subject.join(" ")}
                  </Label>
                  <Label color={c.foregroundMuted}>
                    {author.slice(0, 14)} {date}
                  </Label>
                  <Label code color={c.accent}>
                    {id.slice(0, 8)}
                  </Label>
                </>
              )}
            </Pressable>
          );
        }}
      />
      <Bar>
        <Label grow>
          Git {t("log")} · {lines.filter((l) => l.includes("\x1f")).length}
        </Label>
        {more && (
          <Btn on={more} disabled={limit >= 100000}>
            {t("loadMore")}
          </Btn>
        )}
      </Bar>
    </View>
  );
}
