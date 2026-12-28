import type { Anchor } from "./Menu";
import { useLabels } from "./i18n";
import { useMemo, useState } from "react";
import { View, Pressable } from "react-native";
import { FlatList, Icon } from "@getpaseo/plugin/client/ui";
import { Bar, Btn, Label, Field, Note, useColors, fill } from "./ui";
import { logGraph } from "./log-graph";

type GraphRow = ReturnType<typeof logGraph>["rows"][number];

function RefBadges({ refs }: { refs: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", gap: 4, flexShrink: 1, minWidth: 0, overflow: "hidden" }}>
      {refs.split(", ").map((ref) => {
        const tag = ref.startsWith("tag: ");
        const head = ref === "HEAD" || ref.startsWith("HEAD -> ");
        const color = head ? c.link : tag ? c.statusWarning : c.statusSuccess;
        return (
          <View
            key={ref}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              flexShrink: 1,
              minWidth: 0,
              paddingHorizontal: 5,
              paddingVertical: 1,
              borderRadius: 4,
              backgroundColor: color + "1C",
            }}
          >
            <Icon name={tag ? "Tag" : "GitBranch"} size={12} color={color} />
            <View style={{ flexShrink: 1, minWidth: 0 }}>
              <Label bold={head} color={color}>
                {tag ? ref.slice(5) : ref.replace(/^HEAD -> /, "HEAD → ")}
              </Label>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Graph({
  row,
  selected,
  columns,
  rowHeight,
  span,
}: {
  row: GraphRow;
  selected: boolean;
  columns: number;
  rowHeight: number;
  span: number;
}) {
  const c = useColors();
  const half = rowHeight / 2;
  const colors = [c.link, c.statusSuccess, c.violet, c.statusWarning, c.statusDanger];
  const ink = colors[row.color % colors.length];
  const radius = row.merge || selected ? 7 : 5;
  const pitch = Math.min(18, span / Math.max(1, columns - 1));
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
          left: x(row.column) - radius,
          top: half - radius,
          width: radius * 2,
          height: radius * 2,
          borderRadius: radius,
          borderWidth: 2,
          borderColor: ink,
          backgroundColor: selected ? ink : c.surface0,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {row.merge && (
          <View
            style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: selected ? c.surface0 : ink }}
          />
        )}
      </View>
    </View>
  );
}

export function Log({
  raw,
  hash,
  base,
  select,
  menu,
  more,
  limit,
}: {
  raw: string;
  hash?: string;
  base?: string;
  select: (id: string, multi: boolean) => void;
  menu?: (id: string, anchor: Anchor) => void;
  more?: () => void;
  limit: number;
}) {
  const { t } = useLabels();

  const c = useColors(),
    [filter, set] = useState("");
  const { rows, columns } = useMemo(() => logGraph(raw, filter), [raw, filter]);
  const [width, setWidth] = useState(0);
  const compact = width > 0 && width < 680;
  const rowHeight = compact ? 52 : 34;
  return (
    <View style={fill} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Field search value={filter} set={set} hint={t("searchLoadedCommitsAuthorsBranches")} />
      <FlatList
        data={rows}
        keyExtractor={(row) => row.id}
        ListEmptyComponent={<Note>{t("noMatchingCommits")}</Note>}
        renderItem={({ item }) => {
          const { id, date, author, refs, subject } = item;
          const selected = id === hash || id === base;
          const shortId = (
            <Label code color={c.violet}>
              {id.slice(0, 8)}
            </Label>
          );
          return (
            <Pressable
              {...(menu
                ? {
                    onContextMenu: (e: React.MouseEvent) => {
                      e.preventDefault();
                      e.stopPropagation();
                      menu(id, { x: e.clientX, y: e.clientY });
                    },
                    onLongPress: (e) => menu(id, { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }),
                  }
                : {})}
              accessibilityState={{ selected }}
              accessibilityRole="button"
              onPress={(event) => {
                const keys = event?.nativeEvent as { ctrlKey?: boolean; metaKey?: boolean };
                select(id, !!(keys?.ctrlKey || keys?.metaKey));
              }}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
                flexDirection: "row",
                gap: 8,
                alignItems: "center",
                paddingHorizontal: 8,
                height: rowHeight,
                marginHorizontal: 6,
                borderRadius: 8,
                backgroundColor: selected ? c.selected : pressed || hovered ? c.surface2 : undefined,
              })}
            >
              <Graph
                row={item}
                selected={selected}
                columns={columns}
                rowHeight={rowHeight}
                span={compact ? width * 0.18 : 160}
              />
              <View
                style={{
                  flex: 1,
                  minWidth: 0,
                  flexDirection: compact ? "column" : "row",
                  gap: compact ? 3 : 10,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, ...(!compact && fill) }}>
                  <Label grow bold={selected}>
                    {subject}
                  </Label>
                  {compact && shortId}
                </View>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 9,
                    maxWidth: compact ? "100%" : "60%",
                  }}
                >
                  {!!refs && <RefBadges refs={refs} />}
                  <View style={{ flexShrink: 1, minWidth: 0 }}>
                    <Label color={c.foregroundMuted}>{author.slice(0, 14)}</Label>
                  </View>
                  <View style={{ flexShrink: 0, marginStart: compact ? "auto" : 0 }}>
                    <Label code color={c.foregroundMuted}>
                      {compact && refs && width < 480 ? date.slice(0, 10) : date}
                    </Label>
                  </View>
                  {!compact && shortId}
                </View>
              </View>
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
