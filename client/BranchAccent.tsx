import { useContext, useState, type Ref } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Label, Theme, useColors } from "./ui";

export function ToolbarPicker({
  anchor,
  open,
  title,
  name,
  narrow,
  wide,
  repository,
  expanded,
  disabled,
}: {
  anchor: Ref<View>;
  open: () => void;
  title: string;
  name: string;
  narrow: boolean;
  wide: boolean;
  repository?: boolean;
  expanded?: boolean;
  disabled?: boolean;
}) {
  const { colors: c, spacious } = useContext(Theme);
  const logo = repository && !spacious && !narrow;
  return (
    <Pressable
      ref={anchor}
      collapsable={false}
      accessibilityRole="button"
      accessibilityState={{ expanded, disabled }}
      disabled={disabled}
      onPress={open}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: wide ? 10 : 5,
        minHeight: spacious ? (narrow ? 50 : 62) : 34,
        paddingHorizontal: wide && spacious ? 16 : 6,
        ...(spacious
          ? { borderEndWidth: 1, borderColor: c.border, minWidth: !wide ? 0 : repository ? 308 : 240 }
          : { borderRadius: 5 }),
        backgroundColor: expanded || pressed || hovered ? c.surface2 : undefined,
      })}
    >
      {(!narrow || !repository) && (
        <View style={logo ? { backgroundColor: c.accent, borderRadius: 6, padding: 5 } : undefined}>
          <Icon
            name={repository ? "FolderGit2" : "GitBranch"}
            size={narrow ? 14 : spacious ? 20 : 17}
            color={logo ? c.accentForeground : spacious ? c.foreground : c.violet}
          />
        </View>
      )}
      <View style={{ maxWidth: wide ? (repository ? 225 : 210) : narrow ? 105 : 120, gap: 2, flexGrow: 1 }}>
        {spacious && <Label color={c.foregroundMuted}>{title}</Label>}
        <Label bold={repository || spacious} title={!narrow && repository}>
          {name}
        </Label>
      </View>
      <Icon name={expanded ? "ChevronUp" : "ChevronDown"} size={14} color={c.foregroundMuted} />
    </Pressable>
  );
}

export function Tracking({ value, narrow }: { value: string; narrow: boolean }) {
  const c = useColors();
  const [hover, setHover] = useState(false);
  const [pinned, pin] = useState(false);
  const counts = /^(\S+) \+(\d+) -(\d+)$/.exec(value);
  if (!value) return null;
  if (!counts) {
    return (
      <View style={{ maxWidth: narrow ? 80 : 185, padding: 5 }}>
        <Label code color={c.foregroundMuted}>
          {value}
        </Label>
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value}
      accessibilityState={{ expanded: hover || pinned }}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      onPress={() => pin(!pinned)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        padding: 5,
      }}
    >
      <View style={{ flexDirection: "row", direction: "ltr", gap: 9 }}>
        <Label code color={counts[2] === "0" ? c.foregroundMuted : c.statusSuccess}>
          ↑ {counts[2]}
        </Label>
        <Label code color={counts[3] === "0" ? c.foregroundMuted : c.link}>
          ↓ {counts[3]}
        </Label>
      </View>
      {/* Keep the hover target and surrounding sync actions stationary. */}
      {(hover || pinned) && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            ...(narrow ? { end: "100%" } : { start: "100%" }),
            maxWidth: 200,
            paddingHorizontal: 7,
            paddingVertical: 4,
            borderRadius: 6,
            borderWidth: 1,
            borderColor: c.controlBorder,
            backgroundColor: c.control,
          }}
        >
          <Label code color={c.foregroundMuted}>
            {counts[1]}
          </Label>
        </View>
      )}
    </Pressable>
  );
}
