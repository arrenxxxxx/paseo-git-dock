import { useLabels } from "./i18n";
import { useMemo, useState, useContext } from "react";
import { Modal, Platform, View, Pressable, Text, useWindowDimensions } from "react-native";
import { ScrollView, FlatList, Icon, copyText, useToast } from "@getpaseo/plugin/client/ui";
import type { Entry } from "../shared/api";
import { Label, Bar, Btn, Note, Theme, fill, Field } from "./ui";
import { rowsFor, visibleRows, fileType, stageAction } from "./file-tree";

export function Files({
  files,
  selected,
  indexed,
  busy,
  choose,
  openDiff,
  stage,
  extra,
  checked,
  check,
}: {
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
  const screen = useWindowDimensions();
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
  const menu = current?.kind === "file" ? current : undefined;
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
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 9,
          paddingHorizontal: 12,
          minHeight: 36,
          opacity: disabled ? 0.5 : 1,
          backgroundColor: pressed ? c.surface2 : undefined,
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
      <Bar>
        <Label grow bold>
          {t("filesCount") + " "}
          {files.length}
        </Label>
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
      </Bar>
      <Field
        value={filter}
        set={(s) => {
          setFilter(s);
          setClosed(new Set());
        }}
        hint={t("filterPaths")}
      />
      <FlatList
        data={visible}
        keyExtractor={(r) => r.key}
        ListEmptyComponent={<Note>{filter ? t("noMatches") : t("noChangedFiles")}</Note>}
        renderItem={({ item: r }) => {
          const inset = 6 + Math.min(5, r.depth) * 12;
          if (r.kind !== "file") {
            const open = !closed.has(r.key);
            const name =
              r.kind === "group" ? t(r.label as "staged" | "unstaged" | "untracked" | "conflict") : r.label;
            return (
              <Pressable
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
                  gap: 4,
                  paddingLeft: inset,
                  paddingRight: 8,
                  minHeight: 26,
                  backgroundColor: r.kind === "group" ? c.surface1 : undefined,
                }}
              >
                <Icon name={open ? "ChevronDown" : "ChevronRight"} size={14} color={c.foregroundMuted} />
                {r.kind === "folder" && (
                  <Icon name={open ? "FolderOpen" : "Folder"} size={15} color={c.foregroundMuted} />
                )}
                <Text
                  numberOfLines={1}
                  ellipsizeMode="middle"
                  style={{
                    fontSize: size,
                    color: c.foreground,
                    fontWeight: r.kind === "group" ? "600" : "400",
                    flexShrink: 1,
                  }}
                >
                  {name}
                </Text>
                <Label color={c.foregroundMuted}> {r.count}</Label>
              </Pressable>
            );
          }
          const f = r.file,
            active = selected === f.path && (!local || indexed === r.indexed);
          const [status, color] =
            r.status === "?"
              ? [t("untracked"), c.statusDanger]
              : r.status === "U"
                ? [t("conflict"), c.statusWarning]
                : r.status === "A"
                  ? [t("added"), c.statusSuccess]
                  : r.status === "D"
                    ? [t("delete"), c.foregroundMuted]
                    : [t("modified"), c.accent];
          const action = t(stageAction(f, r.indexed));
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
          return (
            <View
              {...context}
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingLeft: inset + 3,
                paddingRight: 4,
                backgroundColor: active || menu?.key === r.key ? c.surface2 : undefined,
                borderLeftWidth: 2,
                borderColor: active ? c.accent : "transparent",
              }}
            >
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
                style={{
                  ...fill,
                  flexDirection: "row",
                  alignItems: "center",
                  minHeight: 26,
                  gap: 6,
                }}
              >
                <Icon name={fileType(r.label)} color={color} size={15} />
                <Text
                  numberOfLines={1}
                  ellipsizeMode="middle"
                  style={{
                    fontSize: size,
                    color,
                    maxWidth: r.parent ? "72%" : "90%",
                    flexShrink: 1,
                    textDecorationLine: r.status === "D" ? "line-through" : "none",
                  }}
                >
                  {r.label}
                </Text>
                {r.parent && (
                  <Text
                    numberOfLines={1}
                    ellipsizeMode="head"
                    style={{
                      fontSize: size - 1,
                      flex: 1,
                      color: c.foregroundMuted,
                    }}
                  >
                    {r.parent}
                  </Text>
                )}
              </Pressable>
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
                  style={({ pressed }) => ({
                    padding: 5,
                    borderRadius: 4,
                    backgroundColor: pressed ? c.surface2 : undefined,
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
        <Modal transparent visible onRequestClose={close} animationType="none">
          <View style={fill}>
            <Pressable
              accessibilityLabel={t("closeFileMenu")}
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 0,
                right: 0,
              }}
              onPress={close}
            />
            <View
              accessibilityRole="menu"
              accessibilityLabel={menu.label}
              style={{
                position: "absolute",
                width: Math.min(224, screen.width - 16),
                left: Math.max(8, Math.min(target.x, screen.width - 232)),
                top: Math.max(8, Math.min(target.y, screen.height - 460)),
                backgroundColor: c.surface1,
                borderColor: c.border,
                borderWidth: 1,
                borderRadius: 7,
                paddingVertical: 5,
                maxHeight: Math.min(450, screen.height - 16),
              }}
            >
              <ScrollView>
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
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}
