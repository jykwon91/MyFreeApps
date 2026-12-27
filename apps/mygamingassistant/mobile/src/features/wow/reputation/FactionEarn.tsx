import { REPUTATION_EARN_SHOWN, REPUTATION_TEXT } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import { questsFor } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { earnInstanceText, earnKillsHeading, earnKillText, earnQuestsHeading, earnQuestText } from "@mygamingassistant/api-client/wow/lib/reputation/earnText";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { FactionEarn as FactionEarnData } from "@mygamingassistant/api-client/wow/types/reputation/factionEarn";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { REPUTATION_MESSAGES, REPUTATION_TEST_IDS } from "../../../constants/wowReputation";
import DirectionsLink from "../shared/DirectionsLink";
import FoldingSection from "../shared/FoldingSection";
import ProvenanceBadge from "../shared/ProvenanceBadge";

interface FactionEarnProps {
  factionName: string;
  earn: FactionEarnData | null;
  faction: PlayerFaction;
}

/** How to earn the faction's standing, per Classic data: top quests, creatures to farm and instances, folded away until asked for. */
export default function FactionEarn({ factionName, earn, faction }: FactionEarnProps) {
  const { colors, spacing, fontSize } = useTheme();
  const quests = questsFor(earn?.quests ?? [], faction).slice(0, REPUTATION_EARN_SHOWN);
  const kills = questsFor(earn?.kills ?? [], faction).slice(0, REPUTATION_EARN_SHOWN);
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  if (!earn || quests.length + kills.length + earn.instances.length === 0) return <Text style={small}>{REPUTATION_TEXT.noEarn}</Text>;
  const heading = { fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground } as const;
  const kinds = [quests.length > 0 ? "quests" : "", kills.length > 0 ? "creatures" : "", earn.instances.length > 0 ? "instances" : ""].filter(Boolean);
  return (
    <FoldingSection
      actionLabel={`${REPUTATION_MESSAGES.earnTitle}, ${factionName}`}
      summary={kinds.join(", ")}
      testID={REPUTATION_TEST_IDS.earn}
      title={REPUTATION_MESSAGES.earnTitle}
    >
      <ProvenanceBadge provenance={PROVENANCE.classic} />
      {quests.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={heading}>
            {earnQuestsHeading(earn, faction)}
          </Text>
          {quests.map((q) => (
            <Text key={q.id} style={{ fontSize: fontSize.md, color: colors.foreground }}>
              {earnQuestText(q)}
            </Text>
          ))}
        </View>
      ) : null}
      {kills.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={heading}>
            {earnKillsHeading(earn, faction)}
          </Text>
          {kills.map((k) => (
            <View key={k.npcId}>
              <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{earnKillText(k)}</Text>
              <DirectionsLink name={k.name} spot={k.spot} />
            </View>
          ))}
        </View>
      ) : null}
      {earn.instances.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={heading}>
            {REPUTATION_MESSAGES.instances}
          </Text>
          {earn.instances.map((i) => (
            <Text key={i.name} style={{ fontSize: fontSize.md, color: colors.foreground }}>
              {earnInstanceText(i)}
            </Text>
          ))}
        </View>
      ) : null}
    </FoldingSection>
  );
}
