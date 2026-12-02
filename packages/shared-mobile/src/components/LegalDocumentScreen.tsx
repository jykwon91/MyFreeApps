import { ScrollView, Text, View } from "react-native";
import { useTheme } from "../theme/useTheme";
import type { LegalDocumentScreenProps } from "../types/LegalDocumentScreenProps";
import LegalBlockView from "./LegalBlockView";

/** A privacy policy or terms of service, in full and scrollable, the same words as the website's page. */
export default function LegalDocumentScreen({ document, onOpenDocument }: LegalDocumentScreenProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <ScrollView
      contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }}
    >
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.xl, fontWeight: "700" }}>
          {document.title}
        </Text>
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>Last updated: {document.lastUpdated}</Text>
      </View>
      {document.sections.map((section) => (
        <View key={section.id} style={{ gap: spacing.md }}>
          {section.heading ? (
            <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.lg, fontWeight: "700" }}>
              {section.heading}
            </Text>
          ) : null}
          {section.blocks.map((block, index) => (
            <LegalBlockView key={index} block={block} onOpenDocument={onOpenDocument} />
          ))}
        </View>
      ))}
    </ScrollView>
  );
}
