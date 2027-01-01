import type { ProvenanceTag } from "@mygamingassistant/api-client/wow/types/provenance/provenanceTag";
import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import ProvenanceBadge from "../shared/ProvenanceBadge";

interface PreBisFactProps {
  /** The sentence. */
  text: string;
  /** Under the sentence: a place to go, or the items it names. */
  children?: ReactNode;
  /** Where the sentence comes from, one badge each. */
  tags?: readonly ProvenanceTag[];
}

/** One sentence of the plan with the places it names beneath it and its source badges at the end, so a badge never sits in the middle of a wrapped line. */
export default function PreBisFact({ text, children, tags = [] }: PreBisFactProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{text}</Text>
      {children}
      {tags.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          {tags.map((tag, index) => (
            <ProvenanceBadge key={`${index}-${tag.provenance}`} {...tag} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
