import { useLabels } from "./i18n";
import type { useDockTheme } from "./theme";
import { createContext, useContext, type ReactNode } from "react";
import {
  type GestureResponderEvent,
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
}: {
  children: ReactNode;
  color?: string;
  code?: boolean;
  grow?: boolean;
  wrap?: boolean;
  bold?: boolean;
  title?: boolean;
}) {
  const t = useContext(Theme);
  return (
    <Text
      selectable={wrap}
      numberOfLines={wrap ? undefined : 1}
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
  gap: 5,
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
export function Strip({ children }: { children: ReactNode }) {
  return (
    <View style={useBarSurface()}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={barItems}>
        {children}
      </ScrollView>
    </View>
  );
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
}: {
  primary?: boolean;
  children: ReactNode;
  on: () => void;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  wide?: boolean;
  color?: string;
  icon?: string;
}) {
  const c = useColors();
  const ink = primary ? c.onPrimary : danger ? c.statusDanger : active ? c.link : (color ?? c.foreground);
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={on}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
        paddingHorizontal: 9,
        paddingVertical: 6,
        flex: wide ? 1 : undefined,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        borderRadius: 8,
        opacity: disabled ? 0.46 : pressed ? 0.78 : 1,
        backgroundColor: primary
          ? c.primary
          : pressed || hovered
            ? c.surface2
            : active
              ? danger
                ? c.statusDanger + "20"
                : c.selected
              : "transparent",
      })}
    >
      {icon && (
        <Icon name={icon} size={15} color={primary || active || danger || color ? ink : c.foregroundMuted} />
      )}
      <Label grow={wide} bold={primary || active} color={ink}>
        {children}
      </Label>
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
  return (
    <View>
      {search && (
        <View pointerEvents="none" style={{ position: "absolute", start: 20, top: 15, zIndex: 1 }}>
          <Icon name="Search" size={15} color={c.foregroundMuted} />
        </View>
      )}
      <TextInput
        value={value}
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
          borderColor: c.border,
          color: c.foreground,
          padding: 9,
          paddingStart: search ? 31 : 9,
          borderRadius: 9,
          marginHorizontal: 10,
          marginVertical: 5,
          minHeight: multi ? 64 : 32,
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
    <View style={{ padding: 10 }}>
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
            borderColor: c.border,
            overflow: "hidden",
            boxShadow: "0 16px 48px rgba(0,0,0,0.24)",
          }}
        >
          <Bar>
            {back && <Btn on={back}>{t("back")}</Btn>}
            <View style={{ width: 5 }} />
            <Label bold grow>
              {title}
            </Label>
            <Btn on={close}>✕</Btn>
          </Bar>
          <ScrollView
            style={{ flexShrink: 1 }}
            contentContainerStyle={{ padding: 8, gap: 4 }}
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
                gap: 6,
                padding: 10,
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
      accessibilityState={{ selected: active }}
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
        backgroundColor: active ? c.selected : pressed || hovered ? c.surface2 : undefined,
      })}
    >
      {icon && <Icon name={icon} size={15} color={danger ? c.statusDanger : c.foregroundMuted} />}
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
    <Btn icon={value ? "SquareCheck" : "Square"} on={() => set(!value)}>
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
  on,
  children,
  icon,
  color,
  count,
}: {
  active: boolean;
  on: () => void;
  children: ReactNode;
  icon?: string;
  color?: string;
  count?: number;
}) {
  const c = useColors();
  const ink = active ? c.link : c.foregroundMuted;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={on}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 7,
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 9,
        borderWidth: 1,
        borderColor: active ? c.link + "35" : "transparent",
        backgroundColor: active ? c.selected : pressed || hovered ? c.surface2 : undefined,
      })}
    >
      {icon && <Icon name={icon} size={16} color={color ?? ink} />}
      <Label bold={active} color={ink}>
        {children}
      </Label>
      {count !== undefined && <Badge color={ink}>{count}</Badge>}
    </Pressable>
  );
}
