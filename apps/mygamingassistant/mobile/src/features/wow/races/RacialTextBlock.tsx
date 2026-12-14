import { racialTextLines } from "@mygamingassistant/api-client/wow/lib/races/racialTextLines";
import type { PlainProvenance } from "@mygamingassistant/api-client/wow/types/provenance/plainProvenance";
import type { RacialVariant } from "@mygamingassistant/api-client/wow/types/races/racialVariant";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import ProvenanceBadge from "../shared/ProvenanceBadge";

interface RacialTextBlockProps {
  /** "Classic Era" or "Forever", when both are shown; the block is then boxed. */
  heading?: string;
  provenance: PlainProvenance;
  variants: readonly RacialVariant[];
  /** For text that no longer applies. */
  isMuted?: boolean;
}

/** A racial's text from one source, a line per class version, with its source tag. */
export default function RacialTextBlock({ heading, provenance, variants, isMuted = false }: RacialTextBlockProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const box = heading ? { padding: spacing.sm, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border } : null;
  return (
    <View style={[{ gap: spacing.xs }, box]}>
      {heading ? <Text style={{ fontSize: fontSize.sm, fontWeight: "700", color: colors.mutedForeground }}>{heading}</Text> : null}
      {racialTextLines(variants).map((line) => (
        <Text key={line.key} style={{ fontSize: fontSize.md, color: isMuted ? colors.mutedForeground : colors.foreground }}>
          {line.label ? <Text style={{ fontWeight: "600" }}>{line.label}: </Text> : null}
          {line.text}
        </Text>
      ))}
      <ProvenanceBadge provenance={provenance} />
    </View>
  );
}
