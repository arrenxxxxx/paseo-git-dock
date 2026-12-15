import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Label, useColors } from "./ui";

// Decorative artwork only. The actual commit graph lives in Log.
const artwork = {
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 260" fill="none" stroke-width="1.6">
    <g stroke="#52C3AD">
      <path d="M12 149H248" opacity=".55"/>
      <circle cx="40" cy="149" r="3"/><circle cx="106" cy="149" r="3"/><circle cx="218" cy="149" r="3"/>
    </g>
    <g stroke="#9981ED">
      <path d="M40 149C74 149 68 111 102 111H194"/>
      <path d="M194 111C228 111 220 149 248 149" stroke-dasharray="3 5" opacity=".5"/>
      <circle cx="102" cy="111" r="3"/><circle cx="148" cy="111" r="3"/>
      <circle cx="194" cy="111" r="4"/><circle cx="194" cy="111" r="9" fill="#9981ED" opacity=".16"/>
    </g>
    <g stroke="#659FED">
      <path d="M106 149C128 149 124 130 146 130H178C200 130 196 149 218 149"/>
      <circle cx="164" cy="130" r="3"/>
    </g>
  </svg>`,
};

export function BranchAccent() {
  return (
    <View
      pointerEvents="none"
      accessible={false}
      style={{
        flex: 1,
        height: 80,
        overflow: "hidden",
        justifyContent: "center",
        alignItems: "center",
        opacity: 0.78,
      }}
    >
      <View style={{ position: "absolute" }}>
        <Icon icon={artwork} size={260} />
      </View>
    </View>
  );
}

export function Tracking({ value }: { value: string }) {
  const c = useColors();
  const [hover, setHover] = useState(false);
  const [pinned, pin] = useState(false);
  const counts = /^(\S+) \+(\d+) -(\d+)$/.exec(value);
  if (!value) return null;
  const upstream = counts?.[1] ?? value;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value}
      accessibilityState={{ expanded: hover || pinned }}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      onPress={() => pin(!pinned)}
      style={{ flexDirection: "row", alignItems: "center", gap: 9, padding: 5 }}
    >
      {counts && (
        <View style={{ flexDirection: "row", direction: "ltr", gap: 9 }}>
          <Label code color={counts[2] === "0" ? c.foregroundMuted : c.statusSuccess}>
            ↑ {counts[2]}
          </Label>
          <Label code color={counts[3] === "0" ? c.foregroundMuted : c.link}>
            ↓ {counts[3]}
          </Label>
        </View>
      )}
      {(!counts || hover || pinned) && (
        <View style={{ maxWidth: 185 }}>
          <Label code color={c.foregroundMuted}>
            {upstream}
          </Label>
        </View>
      )}
    </Pressable>
  );
}
