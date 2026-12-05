import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { SpellbookSpell } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookSpell";
import { LoadingButton, useTheme } from "@platform/mobile";
import { memo, useContext, useRef, useState, type ComponentRef } from "react";
import { Text, View } from "react-native";
import { SPELL_ICON_SIZE, SPELLBOOK_TEST_IDS } from "../../../constants/wowSpellbook";
import GameIcon from "../shared/GameIcon";
import { ScrollBackContext } from "../shared/ScrollBackContext";
import SpellCardLinks from "./SpellCardLinks";
import SpellCardTags from "./SpellCardTags";
import SpellFirstLevel from "./SpellFirstLevel";
import SpellRankItem from "./SpellRankItem";

/**
 * One spell: icon, name, tags and the first level it can be learned at, then its ranks. A spell with one rank shows
 * it; more stay folded until asked for. Memoised: typing in the search box redraws only the cards that come and go.
 */
function SpellCard({ classId, spell }: { classId: WowClassId; spell: SpellbookSpell }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const scrollBack = useContext(ScrollBackContext);
  const topRef = useRef<ComponentRef<typeof View>>(null);
  const ranks = spell.ranks.length;
  const toggleLabel = isOpen ? SPELLBOOK_COPY.hideRanks : SPELLBOOK_COPY.showRanks(ranks);

  function toggle() {
    // Hiding takes away the ranks above the button, which would leave the reader somewhere further down the page.
    if (isOpen && topRef.current) scrollBack(topRef.current);
    setIsOpen(!isOpen);
  }

  return (
    <View
      collapsable={false}
      ref={topRef}
      style={{ gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={SPELLBOOK_TEST_IDS.card}
    >
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <GameIcon icon={fileIcon(spell.icon)} size={SPELL_ICON_SIZE} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
            {spell.name}
          </Text>
          <SpellCardTags spell={spell} />
          <SpellFirstLevel spell={spell} />
        </View>
      </View>
      {ranks === 1 || isOpen ? (
        <View>
          {spell.ranks.map((rank) => (
            <SpellRankItem key={rank.spell} rank={rank} />
          ))}
        </View>
      ) : null}
      {ranks > 1 ? (
        <LoadingButton accessibilityLabel={`${toggleLabel}, ${spell.name}`} accessibilityState={{ expanded: isOpen }} onPress={toggle} variant="secondary">
          {toggleLabel}
        </LoadingButton>
      ) : null}
      <SpellCardLinks classId={classId} spell={spell} />
    </View>
  );
}

export default memo(SpellCard);
