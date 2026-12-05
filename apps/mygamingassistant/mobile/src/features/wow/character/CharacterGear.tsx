import { PAPER_DOLL_LEFT, PAPER_DOLL_RIGHT, PAPER_DOLL_WEAPONS } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { itemsBySlot, slotContent, visibleSlots } from "@mygamingassistant/api-client/wow/lib/character/characterGear";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";
import CharacterEmptySlot from "./CharacterEmptySlot";
import CharacterSectionHeading from "./CharacterSectionHeading";
import CharacterSlotRow from "./CharacterSlotRow";

const SLOTS = [...PAPER_DOLL_LEFT, ...PAPER_DOLL_RIGHT, ...PAPER_DOLL_WEAPONS];

/** Every gear socket in the game's paper-doll order. Item icons come from the icon map, loaded once this is shown. */
export default function CharacterGear({ character }: { character: CharacterResponse }) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFile();
  const bySlot = itemsBySlot(character.items);
  return (
    <View style={{ gap: spacing.sm }} testID={CHARACTER_TEST_IDS.gear}>
      <CharacterSectionHeading title={CHARACTER_COPY.sections.gear} />
      {visibleSlots(SLOTS, bySlot).map((slot) => {
        const content = slotContent(slot.slot, bySlot);
        if (content.kind !== "item") return <CharacterEmptySlot key={slot.slot} label={slot.label} reason={CHARACTER_COPY.emptySlot[content.kind]} />;
        const icon = icons.status === "ready" ? itemIcon(content.item.item_id, icons.data) : null;
        return <CharacterSlotRow icon={icon} item={content.item} key={slot.slot} slot={slot.label} />;
      })}
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{CHARACTER_COPY.gearNote}</Text>
    </View>
  );
}
