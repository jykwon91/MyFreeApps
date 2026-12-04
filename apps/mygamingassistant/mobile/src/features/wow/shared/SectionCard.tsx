import type { ProvenanceTag } from "@mygamingassistant/api-client/wow/types/provenance/provenanceTag";
import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import ProvenanceBadge from "./ProvenanceBadge";

interface SectionCardProps {
  title: string;
  /** The source tag for everything in the section. */
  tag?: ProvenanceTag;
  children: ReactNode;
}

/** One boxed section of a WoW screen, under its heading. */
export default function SectionCard({ title, tag, children }: SectionCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          {title}
        </Text>
        {tag ? <ProvenanceBadge {...tag} /> : null}
      </View>
      {children}
    </View>
  );
}
