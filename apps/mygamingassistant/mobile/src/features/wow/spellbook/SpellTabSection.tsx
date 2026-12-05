import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import type { SpellbookSpell } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookSpell";
import type { SpellbookTab } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookTab";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { SPELLBOOK_TEST_IDS } from "../../../constants/wowSpellbook";
import SpellCard from "./SpellCard";

interface SpellTabSectionProps {
  classId: WowClassId;
  tab: SpellbookTab;
  spells: readonly SpellbookSpell[];
}

/** One spell tab's heading, with how many spells are under it, and their cards. */
export default function SpellTabSection({ classId, tab, spells }: SpellTabSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }} testID={SPELLBOOK_TEST_IDS.tabHeading}>
        {tab.name} <Text style={{ fontSize: fontSize.sm, fontWeight: "400", color: colors.mutedForeground }}>({spells.length})</Text>
      </Text>
      {spells.map((spell) => (
        <SpellCard classId={classId} key={spell.id} spell={spell} />
      ))}
    </View>
  );
}
