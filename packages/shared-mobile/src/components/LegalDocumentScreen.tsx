import { type ComponentRef, useCallback, useEffect, useRef } from "react";
import { ScrollView, Text, View } from "react-native";
import { useTheme } from "../theme/useTheme";
import type { LegalDocumentScreenProps } from "../types/LegalDocumentScreenProps";
import LegalBlockView from "./LegalBlockView";

/** A privacy policy or terms of service, in full and scrollable, the same words as the website's page. */
export default function LegalDocumentScreen({ document, onOpenDocument, scrollToSection }: LegalDocumentScreenProps) {
  const { colors, spacing, fontSize } = useTheme();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Where each section starts, known once it has been laid out.
  const sectionTops = useRef(new Map<string, number>());

  // The section already scrolled to, so a later layout (a text size change) doesn't pull the reader back.
  const scrolledTo = useRef<string | null>(null);

  const scrollToTarget = useCallback((): void => {
    const top = scrollToSection ? sectionTops.current.get(scrollToSection) : undefined;
    if (top === undefined || scrolledTo.current === scrollToSection) return;
    scrolledTo.current = scrollToSection ?? null;
    scroll.current?.scrollTo({ y: top, animated: false });
  }, [scrollToSection]);

  // For a screen that's already open when a link names another of its sections.
  useEffect(scrollToTarget, [scrollToTarget]);

  return (
    <ScrollView
      contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }}
      contentInsetAdjustmentBehavior="automatic"
      ref={scroll}
      style={{ backgroundColor: colors.background }}
    >
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.xl, fontWeight: "700" }}>
          {document.title}
        </Text>
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>Last updated: {document.lastUpdated}</Text>
      </View>
      {document.sections.map((section) => (
        <View
          key={section.id}
          onLayout={(event) => {
            sectionTops.current.set(section.id, event.nativeEvent.layout.y);
            if (section.id === scrollToSection) scrollToTarget();
          }}
          style={{ gap: spacing.md }}
        >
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
