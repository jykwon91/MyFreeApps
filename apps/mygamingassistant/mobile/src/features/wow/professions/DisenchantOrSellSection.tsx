import { LOOT_RULES_INTRO, LOOT_RULES_TIP, type LootRule } from "@mygamingassistant/api-client/wow/data/professions/crafting/disenchantOrSell";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import SectionCard from "../shared/SectionCard";
import LootCallBadge from "./LootCallBadge";

/** "Disenchant or sell?": one line per kind of loot, the first that fits is the answer. */
export default function DisenchantOrSellSection({ rules }: { rules: readonly LootRule[] }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <SectionCard title={PROFESSIONS_MESSAGES.lootTitle}>
      <View style={{ gap: spacing.md }} testID={PROFESSIONS_TEST_IDS.loot}>
        <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{LOOT_RULES_INTRO}</Text>
        {rules.map((rule, index) => (
          <View key={rule.id} style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }} testID={`${PROFESSIONS_TEST_IDS.lootRule}-${rule.id}`}>
            <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{`${index + 1}. ${rule.when}`}</Text>
            <LootCallBadge call={rule.call} />
            <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{rule.why}</Text>
          </View>
        ))}
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{LOOT_RULES_TIP}</Text>
      </View>
    </SectionCard>
  );
}
