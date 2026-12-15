import { useLabels } from "./i18n";
import type { PluginTheme } from "@getpaseo/plugin";
import { createContext, useContext, type ReactNode } from "react";
import { Text, Pressable, View, TextInput, Platform, Modal, useWindowDimensions } from "react-native";
import { ScrollView, Icon } from "@getpaseo/plugin/client/ui";
export const Theme = createContext<PluginTheme>(null!);
export const useColors = () => useContext(Theme).colors;
export const fill = { flex: 1, minHeight: 0, minWidth: 0 };
export const mono = Platform.OS === "ios" ? "Menlo" : "monospace";
export function Label({
  children,
  color,
  code,
  grow,
  wrap,
  bold,
}: {
  children: ReactNode;
  color?: string;
  code?: boolean;
  grow?: boolean;
  wrap?: boolean;
  bold?: boolean;
}) {
  const t = useContext(Theme);
  return (
    <Text
      selectable={wrap}
      numberOfLines={wrap ? undefined : 1}
      style={{
        color: color ?? t.colors.foreground,
        fontFamily: code ? mono : undefined,
        fontSize: code ? (t.fontSize?.code ?? 12) : (t.fontSize?.sm ?? 13),
        fontWeight: bold ? "600" : "400",
        flex: grow ? 1 : undefined,
      }}
    >
      {children}
    </Text>
  );
}
const barItems = { flexDirection: "row", alignItems: "center", gap: 3, padding: 4 } as const;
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
    <View style={{ ...useBarSurface(), ...barItems, flexWrap: wrap ? "wrap" : "nowrap" }}>
      {children}
    </View>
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
  icon,
}: {
  children: ReactNode;
  on: () => void;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  wide?: boolean;
  icon?: string;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={on}
      style={({ pressed }) => ({
        paddingHorizontal: 8,
        paddingVertical: 6,
        flex: wide ? 1 : undefined,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        borderRadius: 4,
        opacity: disabled ? 0.45 : 1,
        backgroundColor: active ? (danger ? c.statusDanger : c.accent) : pressed ? c.surface2 : "transparent",
      })}
    >
      {icon && <Icon name={icon} size={14} color={active ? c.accentForeground : c.foregroundMuted} />}
      <Label grow={wide} color={active ? c.accentForeground : danger ? c.statusDanger : c.foreground}>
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
}: {
  value: string;
  set: (s: string) => void;
  hint: string;
  multi?: boolean;
}) {
  const t = useContext(Theme),
    c = t.colors;
  return (
    <TextInput
      value={value}
      onChangeText={set}
      placeholder={hint}
      placeholderTextColor={c.foregroundMuted}
      autoCorrect={false}
      autoCapitalize="none"
      multiline={multi}
      style={{
        backgroundColor: c.surface0,
        borderWidth: 1,
        borderColor: c.border,
        color: c.foreground,
        padding: 7,
        borderRadius: 4,
        margin: 4,
        minHeight: multi ? 64 : 32,
        maxHeight: multi ? 180 : undefined,
        fontSize: t.fontSize?.sm ?? 13,
      }}
    />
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
            backgroundColor: c.foreground,
            opacity: 0.18,
          }}
        />
        <View
          style={{
            width: Math.min(screen.width - 24, width),
            maxHeight: screen.height * 0.84,
            backgroundColor: c.surface0,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: c.border,
            overflow: "hidden",
            boxShadow: "0 10px 36px " + c.border,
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
  on: () => void;
  danger?: boolean;
  active?: boolean;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="menuitem"
      disabled={disabled}
      onPress={on}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
        paddingHorizontal: 10,
        paddingVertical: 7,
        gap: 9,
        flexDirection: "row",
        alignItems: "center",
        borderRadius: 5,
        opacity: disabled ? 0.45 : 1,
        backgroundColor: active || pressed || hovered ? c.surface2 : undefined,
      })}
    >
      {icon && <Icon name={icon} size={15} color={danger ? c.statusDanger : c.foregroundMuted} />}
      <Label grow color={danger ? c.statusDanger : active ? c.accent : c.foreground}>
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
export function Tab({ active, on, children }: { active: boolean; on: () => void; children: ReactNode }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={on}
      style={{
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderBottomWidth: 2,
        borderColor: active ? c.accent : "transparent",
      }}
    >
      <Label bold={active} color={active ? c.foreground : c.foregroundMuted}>
        {children}
      </Label>
    </Pressable>
  );
}
