import type { Anchor } from "./Menu";
import { useLabels } from "./i18n";
import { useMemo, useState } from "react";
import { View, Pressable } from "react-native";
import { FlatList } from "@getpaseo/plugin/client/ui";
import { Bar, Btn, Label, Field, Note, useColors, fill } from "./ui";
import { logGraph } from "./log-graph";

const rowHeight = 32;
const half = rowHeight / 2;
type GraphRow = ReturnType<typeof logGraph>["rows"][number];

function Graph({ row, columns }: { row: GraphRow; columns: number }) {
  const c = useColors();
  const colors = [c.link, c.statusSuccess, c.violet, c.statusWarning, c.statusDanger];
  const pitch = Math.min(18, 160 / Math.max(1, columns - 1));
  const x = (column: number) => 7 + column * pitch;
  return (
    <View style={{ width: x(columns - 1) + 7, height: rowHeight, direction: "ltr" }}>
      {row.incoming.map((color, column) => (
        <View
          key={column}
          style={{
            position: "absolute",
            left: x(column) - 1,
            top: 0,
            width: 2,
            height: half + 0.5,
            backgroundColor: colors[color % colors.length],
          }}
        />
      ))}
      {row.edges.map(({ from, to, color }, i) => {
        const dx = x(to) - x(from);
        const length = Math.hypot(dx, half);
        return (
          <View
            key={i}
            style={{
              position: "absolute",
              left: (x(from) + x(to)) / 2 - 1,
              top: half + (half - length) / 2 - 0.5,
              height: length + 1,
              width: 2,
              backgroundColor: colors[color % colors.length],
              transform: [{ rotate: Math.atan2(-dx, half) + "rad" }],
            }}
          />
        );
      })}
      <View
        style={{
          position: "absolute",
          left: x(row.column) - 5,
          top: half - 5,
          width: 10,
          height: 10,
          borderRadius: 5,
          borderWidth: 2,
          borderColor: colors[row.color % colors.length],
          backgroundColor: c.surface0,
        }}
      />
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
  menu?: (id: string, anchor: Anchor) => void;
  more?: () => void;
  limit: number;
}) {
  const { t } = useLabels();

  const c = useColors(),
    [filter, set] = useState("");
  const { rows, columns } = useMemo(() => logGraph(raw, filter), [raw, filter]);
  return (
    <View style={fill}>
      <Field search value={filter} set={set} hint={t("searchLoadedCommitsAuthorsBranches")} />
      <FlatList
        data={rows}
        keyExtractor={(row) => row.id}
        ListEmptyComponent={<Note>{t("noMatchingCommits")}</Note>}
        renderItem={({ item }) => {
          const { id, date, author, refs, subject } = item;
          return (
            <Pressable
              {...(menu
                ? {
                    onContextMenu: (e: React.MouseEvent) => {
                      e.preventDefault();
                      menu(id, { x: e.clientX, y: e.clientY });
                    },
                    onLongPress: (e) => menu(id, { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }),
                  }
                : {})}
              accessibilityState={{ selected: id === hash }}
              onPress={() => select(id)}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
                flexDirection: "row",
                gap: 8,
                alignItems: "center",
                paddingHorizontal: 8,
                height: rowHeight,
                marginHorizontal: 6,
                borderRadius: 8,
                backgroundColor: id === hash ? c.selected : pressed || hovered ? c.surface2 : undefined,
              })}
            >
              <Graph row={item} columns={columns} />
              <Label grow bold={id === hash}>
                {refs && <Label color={c.statusSuccess}>{refs} </Label>}
                {subject}
              </Label>
              <Label color={c.foregroundMuted}>
                {author.slice(0, 14)} {date}
              </Label>
              <Label code color={c.violet}>
                {id.slice(0, 8)}
              </Label>
            </Pressable>
          );
        }}
      />
      <Bar>
        <Label grow>
          Git {t("log")} · {rows.length}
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
