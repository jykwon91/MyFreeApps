import { itemCountsText, specQuestParts, specQuestsFor } from "@mygamingassistant/api-client/wow/crafting/specQuests";
import type { SourceLookup } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import { SPEC_ROW_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/specRowText";
import { spellIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { npcFor } from "@mygamingassistant/api-client/wow/lib/npcs/npcSides";
import type { CraftSpecRecord } from "@mygamingassistant/api-client/wow/types/crafting";
import type { CraftingSpecChoice } from "@mygamingassistant/api-client/wow/types/craftingSpecs";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSION_ICON_SIZE, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import DirectionsLink from "../shared/DirectionsLink";
import GameIcon from "../shared/GameIcon";
import { useWowIconFileContext } from "../shared/wowIconFileContext";

interface CraftSpecChoiceItemProps {
  choice: CraftingSpecChoice;
  /** The generated record for it (Forever name, Classic quests). */
  record: CraftSpecRecord | undefined;
  sources: SourceLookup;
  faction: PlayerFaction;
  chosen: boolean;
}

/** One specialization at the fork: what it's for and how Classic teaches it: the quest for your faction, with directions. */
export default function CraftSpecChoiceItem({ choice, record, sources, faction, chosen }: CraftSpecChoiceItemProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  const quests = specQuestsFor(record, sources, faction);
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View
      style={{ gap: spacing.xs, padding: spacing.md, borderWidth: chosen ? 2 : 1, borderRadius: radius.md, borderColor: chosen ? colors.primary : colors.border }}
      testID={`${PROFESSIONS_TEST_IDS.specChoice}-${choice.id}`}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        {record ? <GameIcon icon={icons ? spellIcon(record.spell, icons) : null} kind="spell" size={PROFESSION_ICON_SIZE} /> : null}
        <Text style={{ flexShrink: 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{record?.name ?? choice.label}</Text>
        {chosen ? <Chip label={SPEC_ROW_TEXT.yourChoice} /> : null}
      </View>
      <Text style={small}>{choice.summary}</Text>
      {choice.howTo.kind === "quests"
        ? quests.map((q) => {
            const giver = npcFor(q.quest.givers, faction);
            const parts = specQuestParts(q, faction);
            return (
              <View key={q.id} style={{ gap: spacing.xs }}>
                <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>
                  {`${SPEC_ROW_TEXT.questLead} `}
                  <Text style={{ fontWeight: "600" }}>{parts.title}</Text>
                  <Text style={{ color: colors.mutedForeground }}>{` ${parts.detail}`}</Text>
                  {`${parts.from}.`}
                </Text>
                <Text style={small}>{`${SPEC_ROW_TEXT.handIn} ${itemCountsText(q.items)}.`}</Text>
                {giver ? <DirectionsLink name={giver.name} spot={giver} /> : null}
              </View>
            );
          })
        : null}
      {choice.howTo.kind === "note" ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{choice.howTo.text}</Text>
          {choice.howTo.spot ? <DirectionsLink name={choice.howTo.spot.label} spot={choice.howTo.spot} /> : null}
        </View>
      ) : null}
    </View>
  );
}
