import { useState } from "react";
import CharacterSectionNote from "@/games/wow-forever/components/character/CharacterSectionNote";
import CharacterProfessionGroup from "@/games/wow-forever/components/character/CharacterProfessionGroup";
import { characterProfessionsNote } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";

/**
 * The character's professions as Blizzard saved them at the last log out:
 * each one's skill, and the recipes it knows, coloured by whether they still
 * give skill-ups. One profession is open at a time.
 */
export default function CharacterProfessionsPanel({ character }: { character: CharacterResponse }) {
  const [open, setOpen] = useState<number | null>(null);
  const note = characterProfessionsNote(character.professions);

  function toggle(professionId: number) {
    setOpen((current) => (current === professionId ? null : professionId));
  }

  return (
    <section aria-labelledby="character-professions-heading" className="space-y-3" data-testid="character-professions">
      <h2 id="character-professions-heading" className="text-lg font-semibold">
        {CHARACTER_COPY.sections.professions}
      </h2>
      {note && (
        <CharacterSectionNote testId="character-professions-note">{note}</CharacterSectionNote>
      )}
      {!note && (
        <>
          <CharacterProfessionGroup
            label={CHARACTER_COPY.mainProfessions}
            professions={character.professions?.primaries ?? []}
            open={open}
            onToggle={toggle}
          />
          <CharacterProfessionGroup
            label={CHARACTER_COPY.secondaryProfessions}
            professions={character.professions?.secondaries ?? []}
            open={open}
            onToggle={toggle}
          />
        </>
      )}
    </section>
  );
}
