import CharacterRender from "@/games/wow-forever/components/character/CharacterRender";
import CharacterSlotList from "@/games/wow-forever/components/character/CharacterSlotList";
import { PAPER_DOLL_LEFT, PAPER_DOLL_RIGHT, PAPER_DOLL_WEAPONS } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { characterFullName } from "@mygamingassistant/api-client/wow/lib/character/characterFullName";
import { itemsBySlot } from "@mygamingassistant/api-client/wow/lib/character/characterGear";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";

/**
 * The game's character pane: armour down the left and right, the picture in
 * the middle, weapons along the bottom. On a phone the picture comes first,
 * then every slot in the same order.
 */
export default function CharacterGear({ character }: { character: CharacterResponse }) {
  const bySlot = itemsBySlot(character.items);
  const name = characterFullName(character);
  return (
    <section aria-label="Equipped gear" className="space-y-3">
      <h2 className="text-lg font-semibold">{CHARACTER_COPY.sections.gear}</h2>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_16rem_minmax(0,1fr)]">
        <div className="lg:order-2">
          <CharacterRender slug={character.slug} name={name} hasRender={character.has_render} />
        </div>
        <CharacterSlotList slots={PAPER_DOLL_LEFT} bySlot={bySlot} className="lg:order-1" label="Left side" />
        <CharacterSlotList slots={PAPER_DOLL_RIGHT} bySlot={bySlot} className="lg:order-3" label="Right side" />
      </div>
      <CharacterSlotList slots={PAPER_DOLL_WEAPONS} bySlot={bySlot} className="sm:grid sm:grid-cols-2 sm:items-start sm:gap-2 sm:space-y-0 lg:grid-cols-3" label="Weapons" />
      <p className="text-xs text-muted-foreground">{CHARACTER_COPY.gearNote}</p>
    </section>
  );
}
