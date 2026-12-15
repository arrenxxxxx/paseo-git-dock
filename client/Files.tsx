import { Menu } from "./Menu";
import { useLabels } from "./i18n";
import { useMemo, useState, useContext } from "react";
import { Platform, View, Pressable, Text } from "react-native";
import { FlatList, Icon, copyText, useToast } from "@getpaseo/plugin/client/ui";
import type { Entry } from "../shared/api";
import { Label, Badge, Btn, Note, Theme, fill, Field, sans } from "./ui";
import { rowsFor, visibleRows, fileType, stageAction } from "./file-tree";

const fileTones = {
  Coffee: "statusWarning",
  Database: "violet",
  FileJson: "statusWarning",
  Settings: "violet",
  Code: "link",
  FileCode: "statusDanger",
  Image: "violet",
  Sheet: "statusSuccess",
  FileText: "foregroundMuted",
} as const;

export function Files({
  files,
  selected,
  indexed,
  busy,
  choose,
  openDiff,
  stage,
  rollback,
  extra,
  checked,
  check,
}: {
  rollback?: (paths: string[], folder: string) => void;
  extra?: (f: Entry, indexed: boolean) => [string, string, () => void][];
  checked?: string[];
  check?: (path: string) => void;
  files: Entry[];
  selected?: string;
  indexed: boolean;
  busy: boolean;
  choose: (f: Entry, indexed: boolean) => void;
  openDiff: (f: Entry, indexed: boolean) => void;
  stage?: (f: Entry, add: boolean) => void;
}) {
  const { t } = useLabels();

  const theme = useContext(Theme),
    c = theme.colors;
  const [filter, setFilter] = useState(""),
    [flat, setFlat] = useState(false),
    [closed, setClosed] = useState(new Set<string>());
  const local = !!stage;
  const toast = useToast();
  const [target, setTarget] = useState<{ key: string; x: number; y: number }>();
  const close = () => setTarget(undefined);
  const rows = useMemo(
    () =>
      rowsFor(
        files.filter((f) => f.path.toLowerCase().includes(filter.toLowerCase())),
        flat,
        local,
      ),
    [files, filter, flat, local],
  );
  const visible = useMemo(() => visibleRows(rows, closed), [rows, closed]);
  const current = target && visible.find((row) => row.key === target.key);
  const menu =
    current?.kind === "file" || (current?.kind === "folder" && current.rollback.length) ? current : undefined;
  function item(label: string, icon: string, action: () => void, disabled = false) {
    return (
      <Pressable
        accessibilityRole="menuitem"
        accessibilityLabel={label}
        disabled={disabled}
        onPress={() => {
          close();
          action();
        }}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 9,
          paddingHorizontal: 12,
          minHeight: 36,
          opacity: disabled ? 0.5 : 1,
          backgroundColor: pressed || hovered ? c.surface2 : undefined,
        })}
      >
        <Icon name={icon} size={15} color={c.foregroundMuted} />
        <Label>{label}</Label>
      </Pressable>
    );
  }
  const collapsed = visible.length < rows.length;
  const size = theme.fontSize?.sm ?? 13;
  return (
    <View style={fill}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingEnd: 6, paddingVertical: 5 }}>
        <View style={fill}>
          <Field
            value={filter}
            set={(s) => {
              setFilter(s);
              setClosed(new Set());
            }}
            hint={t("filterPaths")}
            search
          />
        </View>
        <Btn
          icon={flat ? "FolderTree" : "List"}
          on={() => {
            setFlat(!flat);
            setClosed(new Set());
          }}
        >
          {flat ? t("tree") : t("flat")}
        </Btn>
        {(local || !flat) && (
          <Btn
            on={() =>
              setClosed(
                collapsed
                  ? new Set()
                  : new Set(rows.filter((r) => r.kind !== "file" && r.depth === 0).map((r) => r.key)),
              )
            }
          >
            {collapsed ? t("expand") : t("collapse")}
          </Btn>
        )}
      </View>
      <FlatList
        contentContainerStyle={{ paddingBottom: 8 }}
        data={visible}
        keyExtractor={(r) => r.key}
        ListEmptyComponent={<Note>{filter ? t("noMatches") : t("noChangedFiles")}</Note>}
        renderItem={({ item: r }) => {
          const inset = 10 + Math.min(5, r.depth) * 9;
          const openMenu = (x: number, y: number) => setTarget({ key: r.key, x, y });
          const context =
            Platform.OS === "web"
              ? {
                  onContextMenu(event: React.MouseEvent) {
                    event.preventDefault();
                    event.stopPropagation();
                    openMenu(event.clientX, event.clientY);
                  },
                }
              : {};
          if (r.kind !== "file") {
            const canOpen = r.kind === "folder" && rollback && r.rollback.length > 0;
            const open = !closed.has(r.key);
            const tone =
              r.kind === "folder"
                ? c.foregroundMuted
                : r.indexed
                  ? c.statusSuccess
                  : r.label === "conflict"
                    ? c.statusDanger
                    : r.label === "untracked"
                      ? c.statusWarning
                      : c.link;
            const name =
              r.kind === "group" ? t(r.label as "staged" | "unstaged" | "untracked" | "conflict") : r.label;
            return (
              <Pressable
                {...(canOpen ? context : {})}
                onLongPress={
                  canOpen && Platform.OS !== "web"
                    ? (e) => openMenu(e.nativeEvent.pageX, e.nativeEvent.pageY)
                    : undefined
                }
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                accessibilityLabel={name}
                onPress={() => {
                  const next = new Set(closed);
                  if (!next.delete(r.key)) next.add(r.key);
                  setClosed(next);
                }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  paddingLeft: inset,
                  paddingRight: 8,
                  minHeight: r.kind === "group" ? 36 : 29,
                  marginHorizontal: 5,
                  borderRadius: 8,
                  backgroundColor: menu?.key === r.key ? c.surface2 : undefined,
                }}
              >
                <Icon name={open ? "ChevronDown" : "ChevronRight"} size={14} color={tone} />
                {r.kind === "folder" && (
                  <Icon name={open ? "FolderOpen" : "Folder"} size={15} color={c.foregroundMuted} />
                )}
                <Text
                  numberOfLines={1}
                  ellipsizeMode="middle"
                  style={{
                    fontFamily: sans,
                    fontSize: r.kind === "group" ? size : size - 1,
                    color: tone,
                    fontWeight: r.kind === "group" ? "600" : "400",
                    flexShrink: 1,
                  }}
                >
                  {name}
                </Text>
                {r.kind === "group" ? (
                  <Badge color={tone}>{r.count}</Badge>
                ) : (
                  <Label color={c.foregroundMuted}> {r.count}</Label>
                )}
              </Pressable>
            );
          }
          const f = r.file,
            active = selected === f.path && (!local || indexed === r.indexed);
          const [status, color] =
            r.status === "?"
              ? [t("untracked"), c.statusWarning]
              : r.status === "U"
                ? [t("conflict"), c.statusDanger]
                : r.status === "A"
                  ? [t("added"), c.statusSuccess]
                  : r.status === "D"
                    ? [t("delete"), c.statusDanger]
                    : [t("modified"), c.link];
          const action = t(stageAction(f, r.indexed));
          const icon = fileType(r.label);
          const tint = c[fileTones[icon]];
          return (
            <View
              {...context}
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingLeft: inset,
                paddingRight: 4,
                minHeight: 36,
                marginHorizontal: 7,
                marginVertical: 1,
                borderRadius: 9,
                borderWidth: 1,
                borderColor: active ? c.link + "30" : "transparent",
                backgroundColor: active ? c.selected : menu?.key === r.key ? c.surface2 : undefined,
              }}
            >
              {active && (
                <View
                  style={{
                    position: "absolute",
                    start: 0,
                    top: 7,
                    bottom: 7,
                    width: 3,
                    borderRadius: 2,
                    backgroundColor: c.link,
                  }}
                />
              )}
              {check && r.status !== "U" && (
                <Pressable onPress={() => check(f.path)} style={{ padding: 4 }}>
                  <Icon
                    name={checked?.includes(f.path) ? "SquareCheck" : "Square"}
                    size={15}
                    color={c.accent}
                  />
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={status + " " + f.path}
                onPress={() => choose(f, r.indexed)}
                onLongPress={
                  Platform.OS === "web"
                    ? undefined
                    : (e) => openMenu(e.nativeEvent.pageX, e.nativeEvent.pageY)
                }
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
                  ...fill,
                  flexDirection: "row",
                  alignItems: "center",
                  minHeight: 34,
                  paddingVertical: 4,
                  gap: 8,
                  borderRadius: 7,
                  backgroundColor: !active && (pressed || hovered) ? c.surface2 : undefined,
                })}
              >
                <View style={{ padding: 4, backgroundColor: tint + "17", borderRadius: 6 }}>
                  <Icon name={icon} color={tint} size={15} />
                </View>
                <View style={fill}>
                  <Text
                    numberOfLines={1}
                    ellipsizeMode="middle"
                    style={{
                      fontSize: size,
                      fontFamily: sans,
                      color: active ? c.link : c.foreground,
                      fontWeight: active ? "600" : "400",
                      textDecorationLine: r.status === "D" ? "line-through" : "none",
                    }}
                  >
                    {r.label}
                  </Text>
                  {!!r.parent && (
                    <Text
                      numberOfLines={1}
                      ellipsizeMode="head"
                      style={{ fontSize: size - 2, fontFamily: sans, color: c.foregroundMuted }}
                    >
                      {r.parent}
                    </Text>
                  )}
                </View>
              </Pressable>
              <Text
                style={{
                  color,
                  width: 15,
                  textAlign: "center",
                  fontFamily: sans,
                  fontWeight: "600",
                  fontSize: size - 1,
                }}
              >
                {r.status}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("fileActions") + " " + f.path}
                onPress={(e) => openMenu(e.nativeEvent.pageX, e.nativeEvent.pageY)}
                style={{ padding: 5 }}
              >
                <Icon name="Ellipsis" size={15} color={c.foregroundMuted} />
              </Pressable>
              {stage && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={action + " " + f.path}
                  disabled={busy}
                  onPress={() => stage(f, !r.indexed)}
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
                    padding: 5,
                    borderRadius: 4,
                    backgroundColor: pressed || hovered ? c.surface2 : undefined,
                  })}
                >
                  <Icon
                    name={r.status === "U" ? "TriangleAlert" : r.indexed ? "Minus" : "Plus"}
                    size={16}
                    color={c.foregroundMuted}
                  />
                </Pressable>
              )}
            </View>
          );
        }}
      />
      {target && menu && (
        <Menu
          label={menu.label}
          anchor={target}
          close={close}
          closeLabel={t("closeFileMenu")}
          width={274}
          height={menu.kind === "folder" ? 90 : 450}
        >
          <View
            style={{
              paddingHorizontal: 12,
              paddingVertical: 5,
              borderBottomWidth: 1,
              borderColor: c.border,
            }}
          >
            <Label color={c.foregroundMuted}>{menu.label}</Label>
          </View>
          {menu.kind === "folder" ? (
            item(t("rollback") + "…", "Undo", () => rollback?.(menu.rollback, menu.path), busy)
          ) : (
            <>
              {item(t("showDiff"), "GitCompare", () => openDiff(menu.file, menu.indexed))}
              {stage &&
                item(
                  t(stageAction(menu.file, menu.indexed)),
                  menu.status === "U" ? "TriangleAlert" : menu.indexed ? "Minus" : "Plus",
                  () => stage(menu.file, !menu.indexed),
                  busy,
                )}
              {item(t("copyRelativePath"), "Copy", () => {
                void copyText(menu.file.path).catch(() => toast.error(t("copyFailed")));
              })}
              {extra?.(menu.file, menu.indexed).map(([title, icon, action]) => (
                <View key={title}>{item(title, icon, action, busy)}</View>
              ))}
            </>
          )}
        </Menu>
      )}
    </View>
  );
}
