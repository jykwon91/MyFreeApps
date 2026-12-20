import { CLASSIC_RULE_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { levelRange } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { skillToSkinRange } from "@mygamingassistant/api-client/wow/gathering/skinBandText";
import type { LeatherBracket } from "@mygamingassistant/api-client/wow/types/gathering/leatherBracket";
import type { SkinBand } from "@mygamingassistant/api-client/wow/types/gathering/skinBand";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GATHERING_MESSAGES, GATHERING_SMALL_ICON_SIZE, GATHERING_TEST_IDS } from "../../../constants/wowGathering";
import FoldingSection from "../shared/FoldingSection";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import GatheringItemName from "./GatheringItemName";

interface SkinningLeatherTableProps {
  leather: readonly LeatherBracket[];
  /** Your band: its brackets are marked. */
  band: Pick<SkinBand, "min" | "max">;
}

/** What each beast level skins into and the skill it takes, folded shut. */
export default function SkinningLeatherTable({ leather, band }: SkinningLeatherTableProps) {
  const { colors, spacing, fontSize } = useTheme();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <FoldingSection actionLabel={GATHERING_MESSAGES.leatherTitle} summary={GATHERING_MESSAGES.leatherSummary} testID={GATHERING_TEST_IDS.leather} title={GATHERING_MESSAGES.leatherTitle}>
      <ProvenanceBadge {...CLASSIC_RULE_TAG} />
      {leather.map((bracket) => {
        const isYours = bracket.minLevel <= band.max && bracket.maxLevel >= band.min;
        return (
          <View accessible key={bracket.minLevel} style={{ gap: spacing.xs }}>
            <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
              {levelRange([bracket.minLevel, bracket.maxLevel])} <Text style={muted}>· {skillToSkinRange(bracket.minLevel, bracket.maxLevel)}</Text>
              {isYours ? <Text style={muted}> · {GATHERING_MESSAGES.yourRange}</Text> : null}
            </Text>
            {bracket.leathers.map((item) => (
              <GatheringItemName itemId={item.id} key={item.name} name={item.name} size={GATHERING_SMALL_ICON_SIZE} />
            ))}
          </View>
        );
      })}
    </FoldingSection>
  );
}
