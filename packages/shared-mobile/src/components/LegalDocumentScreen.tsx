import { type ComponentRef, useCallback, useEffect, useRef } from "react";
import { ScrollView, Text, View } from "react-native";
import { useTheme } from "../theme/useTheme";
import type { LegalDocumentScreenProps } from "../types/LegalDocumentScreenProps";
import LegalBlockView from "./LegalBlockView";

/** A privacy policy or terms of service, in full and scrollable, the same words as the website's page. */
export default function LegalDocumentScreen({ document, onOpenDocument, scrollToSection, scrollRequest }: LegalDocumentScreenProps) {
  const { colors, spacing, fontSize } = useTheme();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Where each section starts, known once it has been laid out.
  const sectionTops = useRef(new Map<string, number>());

  // The request already acted on, so a later layout (a text size change) doesn't pull the reader back,
  // while a new request for the same section, after the reader has scrolled away, scrolls again.
  const scrolledFor = useRef<string | null>(null);
  const request = scrollToSection ? `${scrollToSection}:${scrollRequest ?? ""}` : null;

  const scrollToTarget = useCallback((): void => {
    const top = scrollToSection ? sectionTops.current.get(scrollToSection) : undefined;
    if (top === undefined || request === scrolledFor.current) return;
    scrolledFor.current = request;
    // A little above the heading, so it isn't flush with the top edge.
    scroll.current?.scrollTo({ y: Math.max(0, top - spacing.lg), animated: false });
  }, [request, scrollToSection, spacing.lg]);

  // Without a section the screen forgets the last request, so asking for one again scrolls.
  useEffect(() => {
    if (!request) scrolledFor.current = null;
  }, [request]);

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
