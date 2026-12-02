import { Text, View } from "react-native";
import { useTheme } from "../theme/useTheme";
import type { LegalBlockViewProps } from "../types/LegalBlockViewProps";
import LegalRun from "./LegalRun";

const BULLET = "•";

export default function LegalBlockView({ block, onOpenDocument }: LegalBlockViewProps) {
  const { colors, spacing, fontSize } = useTheme();

  if (block.type === "subheading") {
    return (
      <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "700", marginTop: spacing.sm }}>
        {block.text}
      </Text>
    );
  }
  if (block.type === "list") {
    return (
      <View style={{ gap: spacing.sm }}>
        {block.items.map((item, index) => (
          <View key={index} style={{ flexDirection: "row", gap: spacing.sm }}>
            <Text importantForAccessibility="no" style={{ color: colors.foreground, fontSize: fontSize.md }}>
              {BULLET}
            </Text>
            <Text style={{ flex: 1, color: colors.foreground, fontSize: fontSize.md }}>
              <LegalRun content={item} onOpenDocument={onOpenDocument} />
            </Text>
          </View>
        ))}
      </View>
    );
  }
  const isAside = block.tone === "aside";
  return (
    <Text
      style={{
        color: isAside ? colors.mutedForeground : colors.foreground,
        fontSize: isAside ? fontSize.sm : fontSize.md,
        fontStyle: isAside ? "italic" : "normal",
      }}
    >
      <LegalRun content={block.content} onOpenDocument={onOpenDocument} />
    </Text>
  );
}
