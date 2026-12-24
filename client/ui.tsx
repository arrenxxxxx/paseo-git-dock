import { useLabels } from "./i18n";
import type { useDockTheme } from "./theme";
import { createContext, useContext, useState, type ReactNode } from "react";
import {
  type GestureResponderEvent,
  type TextStyle,
  Text,
  Pressable,
  View,
  TextInput,
  Platform,
  Modal,
  useWindowDimensions,
} from "react-native";
import { ScrollView, Icon } from "@getpaseo/plugin/client/ui";
export const Theme = createContext<ReturnType<typeof useDockTheme>>(null!);
export const useColors = () => useContext(Theme).colors;
export const fill = { flex: 1, minHeight: 0, minWidth: 0 };
export const pathWrap: TextStyle = Platform.OS === "web" ? ({ overflowWrap: "anywhere" } as TextStyle) : {};

export const sans =
  Platform.OS === "web" ? "system-ui, sans-serif" : Platform.OS === "ios" ? "System" : "sans-serif";
export const mono = Platform.OS === "ios" ? "Menlo" : "monospace";
export function Label({
  children,
  color,
  code,
  grow,
  wrap,
  bold,
  title,
  lines = 1,
}: {
  children: ReactNode;
  color?: string;
  code?: boolean;
  grow?: boolean;
  wrap?: boolean;
  bold?: boolean;
  title?: boolean;
  lines?: number;
}) {
  const t = useContext(Theme);
  return (
    <Text
      selectable={wrap}
      numberOfLines={wrap ? undefined : lines}
      ellipsizeMode={code ? "middle" : "tail"}
      style={{
        color: color ?? t.colors.foreground,
        fontFamily: code ? mono : sans,
        fontSize: title ? (t.fontSize?.base ?? 16) : code ? (t.fontSize?.code ?? 12) : (t.fontSize?.sm ?? 13),
        fontWeight: bold ? "600" : "400",
        minWidth: 0,
        flex: grow ? 1 : undefined,
      }}
    >
      {children}
    </Text>
  );
}
const barItems = {
  flexDirection: "row",
  alignItems: "center",
  minHeight: 40,
  gap: 7,
  paddingHorizontal: 10,
  paddingVertical: 5,
} as const;
function useBarSurface() {
  const c = useColors();
  return {
    alignSelf: "stretch",
    borderBottomWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface1,
  } as const;
}
export function Bar({ children, wrap }: { children: ReactNode; wrap?: boolean }) {
  return (
    <View style={{ ...useBarSurface(), ...barItems, flexWrap: wrap ? "wrap" : "nowrap" }}>{children}</View>
  );
}
export function Strip({ children, navigation }: { children: ReactNode; navigation?: boolean }) {
  const { spacious, colors } = useContext(Theme);
  return (
    <View style={{ ...useBarSurface(), ...(navigation && spacious && { backgroundColor: colors.surface0 }) }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          ...barItems,
          flexGrow: 1,
          ...(navigation && { paddingVertical: 0, gap: spacious ? 7 : 4, minHeight: spacious ? 45 : 40 }),
        }}
      >
        {children}
      </ScrollView>
    </View>
  );
}
export function Divider() {
  const c = useColors();
  return (
    <View
      style={{
        height: 20,
        width: 1,
        marginHorizontal: 3,
        backgroundColor: c.controlBorder,
      }}
    />
  );
}

type Interaction = { pressed: boolean; hovered?: boolean; focused?: boolean };
type ButtonState = { primary?: boolean; active?: boolean; danger?: boolean; disabled?: boolean };

// Selection persists on hover. Only a command (never a selected option) uses a solid fill.
export function controlStyle(
  c: ReturnType<typeof useColors>,
  { pressed, hovered, focused }: Interaction,
  { primary, active, danger, disabled }: ButtonState = {},
) {
  const tone = danger ? c.statusDanger : c.link;
  const hot = !disabled && (pressed || hovered);
  const fill = primary ? (danger ? c.statusDanger : c.primary) : undefined;
  return {
    borderWidth: 1,
    borderRadius: 5,
    borderColor: focused
      ? c.link
      : disabled
        ? c.border
        : (fill ?? (hot || active ? tone : danger ? tone + "80" : c.controlBorder)),
    backgroundColor: disabled
      ? c.surface2
      : (fill ??
        (danger ? tone + (hot || active ? "22" : "10") : active ? c.selected : hot ? c.surface2 : c.control)),
    opacity: disabled ? 1 : pressed ? 0.8 : hovered && primary ? 0.9 : 1,
  };
}

export function Btn({
  children,
  on,
  active,
  disabled,
  danger,
  wide,
  color,
  icon,
  primary,
  label,
  iconOnly,
  compact,
  quiet,
  segment,
  multiline,
}: ButtonState & {
  children: ReactNode;
  on: () => void;
  label?: string;
  iconOnly?: boolean;
  compact?: boolean;
  quiet?: boolean;
  segment?: "start" | "end";
  multiline?: boolean;
  wide?: boolean;
  color?: string;
  icon?: string;
}) {
  const c = useColors();
  const ink = disabled
    ? c.foregroundMuted
    : primary
      ? danger
        ? c.onDanger
        : c.onPrimary
      : danger
        ? c.statusDanger
        : active
          ? c.link
          : (color ?? c.foreground);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? (iconOnly && typeof children === "string" ? children : undefined)}
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={on}
      style={(state: Interaction) => ({
        ...controlStyle(c, state, { primary, danger, active, disabled }),
        ...(quiet && {
          borderColor: state.focused ? c.link : "transparent",
          backgroundColor: !disabled && (state.hovered || state.pressed) ? c.surface2 : "transparent",
          opacity: disabled ? 0.5 : 1,
        }),
        ...(segment === "start" && { borderTopEndRadius: 0, borderBottomEndRadius: 0, borderEndWidth: 0 }),
        ...(segment === "end" && { borderTopStartRadius: 0, borderBottomStartRadius: 0 }),
        paddingHorizontal: compact || iconOnly ? 5 : 8,
        paddingVertical: compact ? 2 : 5,
        minHeight: compact ? 26 : 31,
        minWidth: compact || segment === "end" ? 26 : 30,
        flex: wide ? 1 : undefined,
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        gap: 5,
      })}
    >
      {icon && (
        <Icon name={icon} size={15} color={primary || active || danger || color ? ink : c.foregroundMuted} />
      )}
      {!iconOnly && (
        <Label
          grow={multiline || (wide && !primary)}
          lines={multiline ? 2 : 1}
          bold={primary || active}
          color={ink}
        >
          {children}
        </Label>
      )}
    </Pressable>
  );
}
export function Field({
  value,
  set,
  hint,
  multi,
  search,
  autoFocus,
  onEscape,
}: {
  value: string;
  set: (s: string) => void;
  hint: string;
  multi?: boolean;
  search?: boolean;
  autoFocus?: boolean;
  onEscape?: () => void;
}) {
  const t = useContext(Theme),
    c = t.colors;
  const [focused, focus] = useState(false);
  return (
    <View>
      {search && (
        <View
          pointerEvents="none"
          style={{ position: "absolute", start: 20, top: 0, bottom: 0, justifyContent: "center", zIndex: 1 }}
        >
          <Icon name="Search" size={15} color={c.foregroundMuted} />
        </View>
      )}
      <TextInput
        value={value}
        accessibilityLabel={hint}
        onFocus={() => focus(true)}
        onBlur={() => focus(false)}
        onChangeText={set}
        placeholder={hint}
        autoFocus={autoFocus}
        onKeyPress={
          onEscape
            ? (e) => {
                if (e.nativeEvent.key === "Escape") onEscape();
              }
            : undefined
        }
        placeholderTextColor={c.foregroundMuted}
        autoCorrect={false}
        autoCapitalize="none"
        multiline={multi}
        style={{
          backgroundColor: c.input,
          fontFamily: sans,
          borderWidth: 1,
          borderColor: focused ? c.link : c.controlBorder,
          ...(Platform.OS === "web" && { outlineColor: c.link }),
          color: c.foreground,
          padding: search ? 6 : 9,
          paddingStart: search ? 31 : 9,
          borderRadius: 7,
          marginHorizontal: 10,
          marginVertical: 5,
          minHeight: multi ? 64 : 32,
          textAlignVertical: multi ? "top" : "center",
          maxHeight: multi ? 180 : undefined,
          fontSize: t.fontSize?.sm ?? 13,
        }}
      />
    </View>
  );
}
export function FloatingStatus({ children }: { children: ReactNode }) {
  return (
    <View
      pointerEvents="box-none"
      style={{ position: "absolute", bottom: 6, left: 6, right: 6, alignItems: "flex-end", zIndex: 2 }}
    >
      <View
        pointerEvents="box-none"
        style={{ width: "100%", maxWidth: 520, borderRadius: 9, overflow: "hidden" }}
      >
        {children}
      </View>
    </View>
  );
}
export function Note({ children, error }: { children: ReactNode; error?: boolean }) {
  const c = useColors();
  return (
    <View
      style={{
        padding: 10,
        ...(error && {
          backgroundColor: c.statusDanger + "10",
          borderStartWidth: 3,
          borderColor: c.statusDanger,
        }),
      }}
    >
      <Label wrap color={error ? c.statusDanger : c.foregroundMuted}>
        {children}
      </Label>
    </View>
  );
}

export function Dialog({
  title,
  close,
  children,
  actions,
  width = 490,
  back,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  actions?: ReactNode;
  width?: number;
  back?: () => void;
}) {
  const { t } = useLabels();

  const c = useColors(),
    screen = useWindowDimensions();
  return (
    <Modal transparent visible onRequestClose={close} animationType="none">
      <View style={{ ...fill, justifyContent: "center", alignItems: "center" }}>
        <Pressable
          onPress={close}
          accessibilityLabel={t("closeDialog")}
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: "#080C16",
            opacity: 0.46,
          }}
        />
        <View
          style={{
            width: Math.min(screen.width - 24, width),
            maxHeight: screen.height * 0.84,
            backgroundColor: c.surface0,
            borderRadius: 15,
            borderWidth: 1,
            borderColor: c.controlBorder,
            overflow: "hidden",
            boxShadow: "0 16px 48px rgba(0,0,0,0.24)",
          }}
        >
          <Bar>
            {back && <Btn on={back}>{t("back")}</Btn>}
            <Label title bold grow lines={2}>
              {title}
            </Label>
            <Btn label={t("closeDialog")} on={close}>
              ✕
            </Btn>
          </Bar>
          <ScrollView
            style={{ flexShrink: 1 }}
            contentContainerStyle={{ padding: 10, gap: 7 }}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          {actions && (
            <View
              style={{
                flexDirection: "row",
                justifyContent: "flex-end",
                alignItems: "center",
                gap: 8,
                padding: 12,
                backgroundColor: c.surface1,
                borderTopWidth: 1,
                borderColor: c.border,
                flexWrap: "wrap",
              }}
            >
              {actions}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}
export function MenuRow({
  title,
  icon,
  detail,
  on,
  danger,
  active,
  disabled,
}: {
  title: string;
  icon?: string;
  detail?: string;
  on: (e: GestureResponderEvent) => void;
  danger?: boolean;
  active?: boolean;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityLabel={title}
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={on}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
        paddingHorizontal: 10,
        paddingVertical: 7,
        gap: 9,
        flexDirection: "row",
        alignItems: "center",
        borderRadius: 8,
        opacity: disabled ? 0.45 : 1,
        backgroundColor: active ? c.selected : !disabled && (pressed || hovered) ? c.surface2 : undefined,
      })}
    >
      {icon && (
        <Icon name={icon} size={15} color={danger ? c.statusDanger : active ? c.link : c.foregroundMuted} />
      )}
      <Label grow bold={active} color={danger ? c.statusDanger : active ? c.link : c.foreground}>
        {title}
      </Label>
      {detail && (
        <View style={{ maxWidth: "44%" }}>
          <Label color={c.foregroundMuted}>{detail}</Label>
        </View>
      )}
    </Pressable>
  );
}
export function Check({
  value,
  set,
  children,
}: {
  value: boolean;
  set: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Btn active={value} icon={value ? "SquareCheck" : "Square"} on={() => set(!value)}>
      {children}
    </Btn>
  );
}
export function Badge({ children, color }: { children: ReactNode; color: string }) {
  return (
    <View
      style={{ backgroundColor: color + "19", paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6 }}
    >
      <Label code color={color}>
        {children}
      </Label>
    </View>
  );
}

export function Tab({
  active,
  narrow,
  on,
  children,
  icon,
  color,
  count,
}: {
  active: boolean;
  narrow?: boolean;
  on: () => void;
  children: ReactNode;
  icon?: string;
  color?: string;
  count?: number;
}) {
  const c = useColors();
  const ink = active ? c.foreground : c.foregroundMuted;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={on}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: narrow ? 3 : 7,
        paddingHorizontal: narrow ? 5 : 10,
        paddingVertical: 6,
        alignSelf: "stretch",
        borderBottomWidth: 2,
        borderColor: active ? c.link : "transparent",
        backgroundColor: pressed || hovered ? c.surface2 : undefined,
      })}
    >
      {icon && <Icon name={icon} size={16} color={color ?? (active ? c.link : ink)} />}
      <Label bold={active} color={ink}>
        {children}
      </Label>
      {count !== undefined && <Badge color={ink}>{count}</Badge>}
    </Pressable>
  );
}
