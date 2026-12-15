import type { PluginTheme } from "@getpaseo/plugin";
import { createContext, useContext, type ReactNode } from "react";
import { Text, Pressable, View, TextInput, Platform } from "react-native";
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
export function Bar({ children, wrap }: { children: ReactNode; wrap?: boolean }) {
  const c = useColors();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        flexWrap: wrap ? "wrap" : "nowrap",
        gap: 3,
        padding: 4,
        borderBottomWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface1,
      }}
    >
      {children}
    </View>
  );
}
export function Strip({ children }: { children: ReactNode }) {
  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Bar>{children}</Bar>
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
        backgroundColor: active ? c.accent : pressed ? c.surface2 : "transparent",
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
