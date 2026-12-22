import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { ASK_TEST_IDS } from "../../../../constants/wowAsk";

interface AskCardProps {
  /** The card's title; a list card (places, items) has none, as on the website. */
  heading?: string;
  children: ReactNode;
}

/** One boxed answer under Claude's reply: a tool's result, with its own heading when it has one. */
export default function AskCard({ heading, children }: AskCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={ASK_TEST_IDS.card}>
      {heading ? (
        <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {heading}
        </Text>
      ) : null}
      {children}
    </View>
  );
}
