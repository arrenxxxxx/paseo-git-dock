import { Menu, MenuButton, type Anchor } from "./Menu";
import { useLabels } from "./i18n";
import { useMemo, useState, useContext, useRef, type ReactNode } from "react";
import { Platform, View, Pressable, Text, type ViewStyle } from "react-native";
import { FlatList, Icon, copyText, useToast } from "@getpaseo/plugin/client/ui";
import type { Entry } from "../shared/api";
import { Label, Btn, MenuRow, Note, Theme, fill, Field, sans } from "./ui";
import { ink } from "./diff-colors";
import { folderMatcher } from "./folder-colors";
import { compactPath, type FileView, rowsFor, visibleRows, fileType, stageAction } from "./file-tree";

export function FileSplit({ narrow, children, preview }: {
  narrow: boolean;
  children: ReactNode;
  preview: ReactNode;
}) {
  const { colors: c, spacious } = useContext(Theme);
  const { t, locale } = useLabels();
  const [width, measure] = useState(0);
  const [preferred, resize] = useState<number>();
  const [dragging, drag] = useState(false);
  const start = useRef({ x: 0, size: 0 });
  const min = 260;
  const max = width ? Math.max(min, width - 370) : 308;
  const clamp = (value: number) => Math.max(min, Math.min(max, value));
  const size = clamp(preferred ?? (spacious ? 308 : 292));

  return (
    <View style={{ ...fill, flexDirection: "row" }} onLayout={(e) => measure(e.nativeEvent.layout.width)}>
      <View style={{ width: narrow ? "100%" : size, backgroundColor: c.surface1 }}>{children}</View>
      {!narrow && (
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t("changedFiles")}
          accessibilityValue={{ min, max, now: size }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => resize(clamp(size + (e.nativeEvent.actionName === "increment" ? 32 : -32)))}
          onStartShouldSetResponder={() => true}
          onResponderGrant={(e) => {
            start.current = { x: e.nativeEvent.pageX, size };
            drag(true);
          }}
          onResponderMove={(e) => {
            const delta = e.nativeEvent.pageX - start.current.x;
            resize(clamp(start.current.size + (locale === "ar" ? -delta : delta)));
          }}
          onResponderTerminationRequest={() => false}
          onResponderRelease={() => drag(false)}
          onResponderTerminate={() => drag(false)}
          style={{
            width: 10,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: c.surface1,
            ...(Platform.OS === "web" ? { cursor: "col-resize", touchAction: "none", userSelect: "none" } : {}),
          } as ViewStyle}
        >
          <View style={{ position: "absolute", width: 1, height: "100%", backgroundColor: dragging ? c.link : c.border }} />
          <View style={{ width: 4, height: 42, borderRadius: 2, backgroundColor: dragging ? c.link : c.foregroundMuted }} />
        </View>
      )}
      {preview}
    </View>
  );
}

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

export type FileAction = [title: string, icon: string, action: () => void, danger?: boolean];

const viewIcons = { tree: "FolderTree", modules: "Layers", flat: "List" } as const;

function pathHint(path: string) {
  if (Platform.OS !== "web") return;
  return (view: View | null) => {
    const element = view as unknown as { setAttribute?: (key: string, value: string) => void } | null;
    element?.setAttribute?.("title", path);
  };
}

export function Files({
  files,
  selected,
  indexed,
  busy,
  choose,
  openDiff,
  stage,
  stageGroup,
  rollback,
  extra,
  checked,
  check,
}: {
  rollback?: (paths: string[], folder: string) => void;
  extra?: (f: Entry, indexed: boolean) => FileAction[];
  checked?: string[];
  check?: (path: string) => void;
  files: Entry[];
  selected?: string;
  indexed: boolean;
  busy: boolean;
  choose: (f: Entry, indexed: boolean) => void;
  openDiff: (f: Entry, indexed: boolean) => void;
  stageGroup?: (paths: string[], add: boolean) => void;
  stage?: (f: Entry, add: boolean) => void;
}) {
  const { t } = useLabels();

  const theme = useContext(Theme),
    { colors: c, spacious } = theme;
  const backgroundFor = useMemo(
    () => folderMatcher(theme.folderRules, theme.mode),
    [theme.folderRules, theme.mode],
  );
  const [filter, setFilter] = useState(""),
    [view, setView] = useState<FileView>("tree"),
    [viewMenu, showViews] = useState<Anchor>(),
    [hover, setHover] = useState<string>(),
    [closed, setClosed] = useState(new Set<string>());
  const flat = view === "flat";
  const local = !!stage;
  const toast = useToast();
  const [target, setTarget] = useState<{ key: string; x: number; y: number }>();
  const close = () => setTarget(undefined);
  const rows = useMemo(
    () =>
      rowsFor(
        files.filter((f) => f.path.toLowerCase().includes(filter.toLowerCase())),
        view,
        local,
      ),
    [files, filter, view, local],
  );
  const visible = useMemo(() => visibleRows(rows, closed), [rows, closed]);
  const current = target && visible.find((row) => row.key === target.key);
  const menu =
    current?.kind === "file" || (current?.kind === "folder" && current.rollback.length) ? current : undefined;
  function item(label: string, icon: string, action: () => void, disabled = false, danger = false) {
    return (
      <MenuRow
        title={label}
        icon={icon}
        danger={danger}
        disabled={disabled}
        on={() => {
          close();
          action();
        }}
      />
    );
  }
  const collapsed = visible.length < rows.length;
  const size = theme.fontSize?.sm ?? 13;
  return (
    <View style={fill}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingEnd: 5,
          minHeight: 42,
          borderBottomWidth: 1,
          borderColor: c.border,
        }}
      >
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
        <MenuButton quiet iconOnly icon={viewIcons[view]} label={t("fileView")} on={showViews}>
          {t(view)}
        </MenuButton>
        {viewMenu && (
          <Menu anchor={viewMenu} label={t("fileView")} width={230} height={140} close={() => showViews(undefined)}>
            {(["tree", "modules", "flat"] as const).map((next) => (
              <MenuRow
                key={next}
                title={t(next)}
                icon={viewIcons[next]}
                active={view === next}
                on={() => {
                  if (next !== view) {
                    setView(next);
                    setClosed(new Set());
                  }
                  showViews(undefined);
                }}
              />
            ))}
          </Menu>
        )}
        {(local || !flat) && (
          <>
            <Btn
              quiet
              iconOnly
              icon={collapsed ? "ChevronsUpDown" : "ChevronsDownUp"}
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
          </>
        )}
      </View>
      <FlatList
        contentContainerStyle={{ paddingBottom: 8 }}
        data={visible}
        keyExtractor={(r) => r.key}
        ListEmptyComponent={<Note>{filter ? t("noMatches") : t("noChangedFiles")}</Note>}
        renderItem={({ item: r }) => {
          const depth = Math.min(r.depth, 6);
          const inset = flat ? 6 : 4 + depth * 10;
          const guides = !flat && Array.from({ length: depth }, (_, i) => (
            <View
              key={i}
              pointerEvents="none"
              style={{
                position: "absolute", top: 0, bottom: 0, width: 1,
                start: 10 + i * 10 + (r.kind === "file" && !spacious ? 5 : 0), backgroundColor: c.border, opacity: 0.6,
              }}
            />
          ));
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
          const background = r.kind === "group" ? undefined : backgroundFor(r.kind === "folder" ? r.path : r.file.path);
          const muted = background ? ink(background, c.foregroundMuted) : c.foregroundMuted;
          const hoverColor = background ? c.link + "18" : c.surface2;
          if (r.kind !== "file") {
            const canOpen = r.kind === "folder" && rollback && r.rollback.length > 0;
            const open = !closed.has(r.key);
            const textColor =
              r.kind === "folder"
                ? muted
                : r.label === "conflict" ? c.statusDanger : c.foreground;
            const name =
              r.kind === "group" ? t(r.label as "staged" | "unstaged" | "untracked" | "conflict") : r.label;
            const group = r.kind === "group" && r.label !== "conflict" && !check && !!stageGroup;
            const action = group && (
              <Pressable
                accessibilityRole={spacious ? "checkbox" : "button"}
                accessibilityState={{ checked: spacious ? r.indexed : undefined, disabled: busy }}
                accessibilityLabel={
                  `${t(r.indexed ? "unstage" : "stage")} · ${name} (${r.count})`
                }
                disabled={busy}
                style={{ padding: 6, opacity: busy ? 0.5 : 1 }}
                onPress={() => stageGroup(r.entries.map((entry) => entry.path), !r.indexed)}
              >
                <Icon
                  name={spacious ? (r.indexed ? "SquareCheck" : "Square") : r.indexed ? "Minus" : "Plus"}
                  color={spacious && r.indexed ? c.link : c.foregroundMuted}
                  size={16}
                />
              </Pressable>
            );
            return (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingHorizontal: spacious ? 6 : 5,
                  backgroundColor: background,
                  ...(r.kind === "group" && {
                    borderTopWidth: r.key === rows[0].key ? 0 : 1,
                    borderColor: c.border,
                    marginTop: r.key === rows[0].key ? 0 : 5,
                  }),
                }}
              >
                {spacious && action}
                <Pressable
                  ref={r.kind === "folder" ? pathHint(r.path) : undefined}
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
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    flex: 1,
                    paddingStart: spacious && group ? 2 : inset,
                    paddingEnd: 8,
                    minHeight: r.kind === "group" ? 35 : 28,
                    borderRadius: 4,
                    backgroundColor: menu?.key === r.key || pressed || hovered ? hoverColor : undefined,
                  })}
                >
                  {guides}
                  {!(spacious && group) && (
                    <Icon name={open ? "ChevronDown" : "ChevronRight"} size={14} color={muted} />
                  )}
                  {r.kind === "folder" && (
                    <Icon name={open ? "FolderOpen" : "Folder"} size={15} color={textColor} />
                  )}
                  <Text
                    numberOfLines={1}
                    style={{
                      minWidth: 0,
                      fontFamily: sans,
                      fontSize: r.kind === "group" ? size : size - 1,
                      color: textColor,
                      fontWeight: r.kind === "group" ? "600" : "400",
                      flexShrink: 1,
                    }}
                  >
                    {r.kind === "folder" ? compactPath(name) : name}
                  </Text>
                  <Text style={{ fontFamily: sans, fontSize: size - 2, color: muted }}>
                    {r.count}
                  </Text>
                  {spacious && group && (
                    <>
                      <View style={{ flexGrow: 1 }} />
                      <Icon
                        name={open ? "ChevronDown" : "ChevronRight"}
                        size={14}
                        color={c.foregroundMuted}
                      />
                    </>
                  )}
                </Pressable>
                {!spacious && action}
              </View>
            );
          }
          const f = r.file,
            active = selected === f.path && (!local || indexed === r.indexed);
          const rowInk = (color: string) => background && !active && menu?.key !== r.key ? ink(background, color) : color;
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
          const stageBox = spacious && !check && r.status !== "U" && stage;
          const marked = check ? checked?.includes(f.path) : r.indexed;
          const icon = fileType(r.label);
          const tint = c[fileTones[icon]];
          return (
            <View
              {...context}
              ref={pathHint(f.path)}
              onPointerEnter={() => setHover(r.key)}
              onPointerLeave={() => setHover(undefined)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingStart: spacious && flat && (stageBox || check) ? 6 : inset + (spacious ? 0 : 5),
                paddingEnd: 8,
                minHeight: r.parent ? 44 : 29,
                borderRadius: active && !spacious ? 4 : 0,
                backgroundColor: active ? c.selected : menu?.key === r.key ? c.surface2 : background,
              }}
            >
              {guides}
              {spacious && active && (
                <View
                  style={{
                    position: "absolute",
                    start: 0,
                    top: 0,
                    bottom: 0,
                    width: 3,
                    borderRadius: 2,
                    backgroundColor: c.link,
                  }}
                />
              )}
              {(check || stageBox) && r.status !== "U" && (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: !!marked, disabled: busy }}
                  accessibilityLabel={check ? f.path : action + " " + f.path}
                  disabled={busy}
                  onPress={() => (check ? check(f.path) : stage?.(f, !r.indexed))}
                  style={{ padding: 6, marginEnd: 3, opacity: busy ? 0.5 : 1 }}
                >
                  <Icon
                    name={marked ? "SquareCheck" : "Square"}
                    size={16}
                    color={marked ? c.link : c.foregroundMuted}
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
                  minHeight: r.parent ? 44 : 29,
                  paddingVertical: 2,
                  gap: 8,
                  borderRadius: 7,
                  backgroundColor: !active && (pressed || hovered) ? hoverColor : undefined,
                })}
              >
                <Icon name={icon} color={rowInk(tint)} size={16} />
                <View style={fill}>
                  <Text
                    numberOfLines={1}
                    style={{
                      minWidth: 0,
                      flexShrink: 1,
                      fontSize: size,
                      fontFamily: sans,
                      color: rowInk(c.foreground),
                      fontWeight: active ? "600" : "400",
                      textDecorationLine: r.status === "D" ? "line-through" : "none",
                    }}
                  >
                    {r.label}
                  </Text>
                  {!!r.parent && (
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: size - 2,
                        fontFamily: sans,
                        color: rowInk(c.foregroundMuted),
                      }}
                    >
                      {compactPath(r.parent)}
                    </Text>
                  )}
                </View>
              </Pressable>
              <Text
                style={{
                  color: rowInk(color),
                  width: 15,
                  textAlign: "center",
                  fontFamily: sans,
                  fontWeight: "600",
                  fontSize: size - 1,
                }}
              >
                {r.status}
              </Text>
              {(Platform.OS !== "web" || hover === r.key || active || menu?.key === r.key) && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("fileActions") + " " + f.path}
                  onPress={(e) => openMenu(e.nativeEvent.pageX, e.nativeEvent.pageY)}
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
                    backgroundColor: pressed || hovered ? c.surface2 : undefined,
                    borderRadius: 4,
                    padding: 4,
                    marginHorizontal: 5,
                  })}
                >
                  <Icon name="Ellipsis" size={15} color={c.foregroundMuted} />
                </Pressable>
              )}
              {stage && !stageBox && (
                <Btn
                  compact
                  iconOnly
                  label={action + " " + f.path}
                  icon={r.status === "U" ? "TriangleAlert" : r.indexed ? "Minus" : "Plus"}
                  color={r.status === "U" ? c.statusDanger : r.indexed ? c.foreground : c.statusSuccess}
                  disabled={busy}
                  on={() => stage(f, !r.indexed)}
                >
                  {action}
                </Btn>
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
            item(t("rollback") + "…", "Undo", () => rollback?.(menu.rollback, menu.path), busy, true)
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
              {extra?.(menu.file, menu.indexed).map(([title, icon, action, danger]) => (
                <View key={title}>{item(title, icon, action, busy, danger)}</View>
              ))}
            </>
          )}
        </Menu>
      )}
    </View>
  );
}
