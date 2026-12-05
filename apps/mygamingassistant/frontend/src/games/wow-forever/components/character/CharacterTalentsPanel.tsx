import CharacterSectionNote from "@/games/wow-forever/components/character/CharacterSectionNote";
import CharacterTalentSetView from "@/games/wow-forever/components/character/CharacterTalentSetView";
import { characterClassId } from "@mygamingassistant/api-client/wow/lib/character/characterClassId";
import { characterTalentsNote, talentSetLabel } from "@mygamingassistant/api-client/wow/lib/character/characterTalents";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";

/**
 * The character's talents as Blizzard saved them at the last log out, read
 * against MGA's copy of the class's trees (the talent calculator's), so the
 * rank text is the same Forever text the calculator shows.
 */
export default function CharacterTalentsPanel({ character }: { character: CharacterResponse }) {
  const classId = characterClassId(character.class_name);
  const note = characterTalentsNote(character.talents, classId, character.class_name);
  const groups = character.talents?.groups ?? [];
  return (
    <section aria-labelledby="character-talents-heading" className="space-y-3" data-testid="character-talents">
      <h2 id="character-talents-heading" className="text-lg font-semibold">
        {CHARACTER_COPY.sections.talents}
      </h2>
      {note && <CharacterSectionNote testId="character-talents-note">{note}</CharacterSectionNote>}
      {!note && classId !== undefined && (
        <>
          {groups.map((group, i) => (
            <CharacterTalentSetView
              // Keyed by character so another lookup starts fresh (main tree, nothing open).
              key={`${character.slug}-${group.active}-${i}`}
              classId={classId}
              group={group}
              level={character.level}
              label={talentSetLabel(group.active, groups.length)}
            />
          ))}
          <p className="text-xs text-muted-foreground">{CHARACTER_COPY.talentsNote}</p>
        </>
      )}
    </section>
  );
}
