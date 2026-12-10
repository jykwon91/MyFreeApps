import { CHARACTER_STATS_TAB_LABELS, CHARACTER_STATS_TABS } from "@mygamingassistant/api-client/wow/data/character/characterStatsConfig";
import { useCharacterStatsTab } from "@mygamingassistant/api-client/wow/hooks/useCharacterStatsTab";
import { tabLines } from "@mygamingassistant/api-client/wow/lib/character/characterStats";
import type { CharacterItem } from "@mygamingassistant/api-client/wow/types/character/characterItem";
import type { CharacterStats } from "@mygamingassistant/api-client/wow/types/character/characterStats";
import { SegmentedControl, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { CHARACTER_MESSAGES, CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";
import CharacterStatRows from "./CharacterStatRows";

const SEGMENTS = CHARACTER_STATS_TABS.map((value) => ({ value, label: CHARACTER_STATS_TAB_LABELS[value] }));

interface CharacterStatsTabsProps {
  stats: CharacterStats;
  className: string;
  items: readonly CharacterItem[];
}

/** The game pane's Melee / Ranged / Spell / Defenses drop-down, as tabs. The pick is remembered on the phone. */
export default function CharacterStatsTabs({ stats, className, items }: CharacterStatsTabsProps) {
  const { spacing } = useTheme();
  const [tab, setTab] = useCharacterStatsTab(className);
  return (
    <View style={{ gap: spacing.sm }}>
      <View testID={CHARACTER_TEST_IDS.statTabs}>
        <SegmentedControl accessibilityLabel={CHARACTER_MESSAGES.statGroup} onChange={setTab} segments={SEGMENTS} value={tab} />
      </View>
      <CharacterStatRows lines={tabLines(stats, tab, items)} testID={CHARACTER_TEST_IDS.tabLines} />
    </View>
  );
}
