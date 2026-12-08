import { RARE_CLASSIFICATION, RARE_CLASSIFICATION_LABEL, RARES_EMPTY } from "@mygamingassistant/api-client/wow/data/rares/raresConfig";
import { rareLevelText, rareWhereText } from "@mygamingassistant/api-client/wow/lib/rares/rareText";
import { targetLine } from "@mygamingassistant/api-client/wow/lib/rares/targetMacros";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { Rare } from "@mygamingassistant/api-client/wow/types/rares/rare";
import { useTheme } from "@platform/mobile";
import { memo } from "react";
import { Text, View } from "react-native";
import { RARES_MESSAGES, RARES_TEST_IDS } from "../../../constants/wowRares";
import CheckRow from "../checklists/CheckRow";
import MacroLineActions from "../shared/MacroLineActions";
import MacroTextBox from "../shared/MacroTextBox";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import RareDrops from "./RareDrops";

interface RareCardProps {
  rare: Rare;
  icons: WowIconFile | null;
  isSeen: boolean;
  onToggle: (rare: Rare) => void;
}

/** One rare: name, rank and level with their source tags, where it spawns, its `/target` line to copy, its drops and the "Seen / killed" tick. */
function RareCard({ rare, icons, isSeen, onToggle }: RareCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const level = rareLevelText(rare);
  const where = rareWhereText(rare);
  const isElite = rare.classification === RARE_CLASSIFICATION.rareElite;
  const line = targetLine(rare.name);
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card, opacity: isSeen ? 0.7 : 1 }}
      testID={RARES_TEST_IDS.card}
    >
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {rare.name}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm, rowGap: spacing.xs }}>
        <Text style={{ ...small, fontWeight: isElite ? "600" : "400", color: isElite ? colors.foreground : colors.mutedForeground }}>
          {isElite ? <Text accessibilityElementsHidden>★ </Text> : null}
          {RARE_CLASSIFICATION_LABEL[rare.classification]}
        </Text>
        {rare.seenOn !== null ? <ProvenanceBadge date={rare.seenOn} provenance={PROVENANCE.seen} /> : <ProvenanceBadge provenance={PROVENANCE.classic} />}
        {level ? <Text style={small}>{level}</Text> : null}
        {level ? <ProvenanceBadge provenance={PROVENANCE.classic} /> : null}
      </View>
      {where ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{where}</Text>
          <ProvenanceBadge provenance={PROVENANCE.classic} />
        </View>
      ) : (
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{RARES_EMPTY.newInForever}</Text>
      )}
      <MacroTextBox text={line} />
      <MacroLineActions text={line} title={RARES_MESSAGES.copyTarget(rare.name)} />
      <RareDrops icons={icons} rare={rare} />
      <CheckRow accessibilityLabel={RARES_MESSAGES.seenLabel(rare.name)} isChecked={isSeen} label={RARES_MESSAGES.seen} onToggle={() => onToggle(rare)} testID={RARES_TEST_IDS.seen} />
    </View>
  );
}

export default memo(RareCard);
