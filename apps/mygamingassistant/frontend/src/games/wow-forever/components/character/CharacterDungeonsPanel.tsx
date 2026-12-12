import CharacterCollapsibleSection from "@/games/wow-forever/components/character/CharacterCollapsibleSection";
import CharacterDungeonRow from "@/games/wow-forever/components/character/CharacterDungeonRow";
import CharacterSectionNote from "@/games/wow-forever/components/character/CharacterSectionNote";
import { DUNGEONS_FAILED_NOTE, DUNGEONS_FRESHNESS_NOTE } from "@mygamingassistant/api-client/wow/data/character/characterDungeonsConfig";
import { dungeonCompletions, dungeonsSummary, dungeonTitle } from "@mygamingassistant/api-client/wow/lib/character/characterDungeons";
import { formatWhole } from "@mygamingassistant/api-client/wow/lib/character/formatWhole";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";

/** Every dungeon in level order, done (its final boss killed) or not. Starts open. */
export default function CharacterDungeonsPanel({ character }: { character: CharacterResponse }) {
  const dungeons = character.dungeons;
  return (
    <CharacterCollapsibleSection
      title={CHARACTER_COPY.sections.dungeons}
      summary={dungeonsSummary(dungeons)}
      defaultOpen
      testId="character-dungeons"
    >
      {!dungeons && <CharacterSectionNote testId="character-dungeons-note">{DUNGEONS_FAILED_NOTE}</CharacterSectionNote>}
      {dungeons && (
        <>
          <p className="text-sm" data-testid="character-dungeon-runs">
            {CHARACTER_COPY.dungeonsCompleted} <span className="font-medium">{formatWhole(dungeonCompletions(dungeons))}</span>
          </p>
          <ul aria-label={CHARACTER_COPY.sections.dungeons} className="divide-y">
            {dungeons.dungeons.map((dungeon) => (
              <CharacterDungeonRow key={dungeonTitle(dungeon)} dungeon={dungeon} level={character.level} />
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">{DUNGEONS_FRESHNESS_NOTE}</p>
        </>
      )}
    </CharacterCollapsibleSection>
  );
}
