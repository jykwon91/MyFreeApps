import type { ProvenanceTag } from "@mygamingassistant/api-client/wow/types/provenance/provenanceTag";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import BulletLine from "../shared/BulletLine";
import ProvenanceBadge from "../shared/ProvenanceBadge";

interface RaidFactStageProps {
  /** The stage's one sentence (or the lead-in to its list). */
  text: string;
  proof: ProvenanceTag;
  /** Rules of thumb under the sentence. */
  bullets?: readonly string[];
}

/** A stage with nothing to tick: what Blizzard has said (or not), where that comes from, and any rules of thumb. */
export default function RaidFactStage({ text, proof, bullets = [] }: RaidFactStageProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{text}</Text>
      <ProvenanceBadge {...proof} />
      {bullets.map((note) => (
        <BulletLine key={note} text={note} />
      ))}
    </View>
  );
}
