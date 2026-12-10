import CharacterResistanceList from "@/games/wow-forever/components/character/CharacterResistanceList";
import CharacterSectionNote from "@/games/wow-forever/components/character/CharacterSectionNote";
import CharacterStatList from "@/games/wow-forever/components/character/CharacterStatList";
import CharacterStatsTabs from "@/games/wow-forever/components/character/CharacterStatsTabs";
import { attributeLines, summaryLines } from "@mygamingassistant/api-client/wow/lib/character/characterStats";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";

/**
 * The game's character pane numbers: health and armor, the five attributes
 * with what gear adds, the Melee / Ranged / Spell / Defenses group, and
 * resistances. All Blizzard's own totals at the last log out.
 */
export default function CharacterStatsPanel({ character }: { character: CharacterResponse }) {
  const stats = character.stats;
  return (
    <section aria-label="Character stats" className="space-y-3">
      <h2 className="text-lg font-semibold">{CHARACTER_COPY.sections.stats}</h2>
      {stats ? (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-3">
              <CharacterStatList lines={summaryLines(stats)} label="Summary" />
              <CharacterStatList lines={attributeLines(stats)} label="Attributes" />
            </div>
            <CharacterStatsTabs stats={stats} characterClass={character.class_name} items={character.items} />
          </div>
          <CharacterResistanceList resistances={stats.resistances} />
          <p className="text-xs text-muted-foreground">{CHARACTER_COPY.statsNote}</p>
        </>
      ) : (
        <CharacterSectionNote>{CHARACTER_COPY.noStats}</CharacterSectionNote>
      )}
    </section>
  );
}
