import { PRE_BIS_DUNGEON_ACCESS } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { chanceText } from "@mygamingassistant/api-client/wow/lib/preBis/chanceText";
import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import type { PreBisRun } from "@mygamingassistant/api-client/wow/types/preBis/preBisRun";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PRE_BIS_ITEM_ICON_SIZE, PRE_BIS_TEST_IDS } from "../../../constants/wowPreBis";
import ItemNameWithIcon from "../items/ItemNameWithIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";
import PreBisPlace from "./PreBisPlace";

interface PreBisRunsSectionProps {
  runs: readonly PreBisRun[];
  clashes: ReadonlyMap<number, readonly string[]>;
}

/** One checklist per dungeon, most upgrades first: quests to pick up first, what drops, recipes to collect. */
export default function PreBisRunsSection({ runs, clashes }: PreBisRunsSectionProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const body = { fontSize: fontSize.md, color: colors.foreground };
  const subheading = { fontSize: fontSize.md, fontWeight: "600", color: colors.foreground } as const;
  return (
    <View style={{ gap: spacing.md }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {PRE_BIS_COPY.sections.runs.heading}
      </Text>
      {runs.length === 0 ? <Text style={body}>{PRE_BIS_COPY.noRunLeft}</Text> : null}
      {runs.map((run) => (
        <View key={run.instance.id} style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={PRE_BIS_TEST_IDS.run}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
            {run.instance.name} <Text style={{ fontSize: fontSize.md, fontWeight: "400", color: colors.mutedForeground }}>{PRE_BIS_COPY.runSlots(run.slots)}</Text>
          </Text>
          <PreBisPlace spot={run.instance.entrance} />
          <View style={{ alignSelf: "flex-start" }}>
            <ProvenanceBadge {...PRE_BIS_PROOF.instance} />
          </View>
          {PRE_BIS_DUNGEON_ACCESS[run.instance.id] ? <Text style={body}>{`${PRE_BIS_COPY.key} ${PRE_BIS_DUNGEON_ACCESS[run.instance.id]}`}</Text> : null}
          {run.quests.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <Text accessibilityRole="header" style={subheading}>
                {PRE_BIS_COPY.beforeYouGo}
              </Text>
              {run.quests.map((quest) => (
                <View key={quest.questId} style={{ gap: spacing.xs }}>
                  <WowLink fallback={<Text style={{ ...body, fontWeight: "600" }}>{quest.title}</Text>} href={questPageHref(quest.questId)}>
                    {(open) => <TextLink label={quest.title} onPress={open} />}
                  </WowLink>
                  {quest.rewards.map((reward, index) => (
                    <View key={`${index}-${reward.itemId}`} style={{ gap: spacing.xs }}>
                      {index > 0 ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PRE_BIS_COPY.rewardJoin(clashes.has(reward.itemId))}</Text> : null}
                      <ItemNameWithIcon itemId={reward.itemId} name={reward.name} size={PRE_BIS_ITEM_ICON_SIZE} />
                      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
                        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{reward.slot}</Text>
                        <ProvenanceBadge {...reward.proof} />
                      </View>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          ) : null}
          {run.drops.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <Text accessibilityRole="header" style={subheading}>
                {PRE_BIS_COPY.lootToWatch}
              </Text>
              {run.drops.map((drop, index) => (
                <View key={`${index}-${drop.itemId}`}>
                  <ItemNameWithIcon itemId={drop.itemId} name={drop.name} size={PRE_BIS_ITEM_ICON_SIZE} />
                  <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PRE_BIS_COPY.dropLine(drop.slot, drop.mob, chanceText(drop.chance))}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {run.recipes.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <Text accessibilityRole="header" style={subheading}>
                {PRE_BIS_COPY.recipesHere}
              </Text>
              {run.recipes.map((recipe, index) => (
                <View key={`${index}-${recipe.itemId}`}>
                  <ItemNameWithIcon itemId={recipe.itemId} name={recipe.name} size={PRE_BIS_ITEM_ICON_SIZE} />
                  <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PRE_BIS_COPY.recipeLine(recipe.mob, chanceText(recipe.chance))}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}
