import { useTheme } from "@platform/mobile";
import type { ProvenanceTag } from "@mygamingassistant/api-client/wow/types/provenance/provenanceTag";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import ProvenanceBadge from "../shared/ProvenanceBadge";

interface ItemSourceBlockProps {
  title: string;
  /** Where the block's facts come from, tagged once on its heading. */
  tag: ProvenanceTag;
  isRuled: boolean;
  children: ReactNode;
}

/** One way to get the item: a heading, its source badge, its rows. */
export default function ItemSourceBlock({ title, tag, isRuled, children }: ItemSourceBlockProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm, paddingTop: isRuled ? spacing.md : 0, borderTopWidth: isRuled ? 1 : 0, borderColor: colors.border }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {title}
        </Text>
        <ProvenanceBadge {...tag} />
      </View>
      {children}
    </View>
  );
}
