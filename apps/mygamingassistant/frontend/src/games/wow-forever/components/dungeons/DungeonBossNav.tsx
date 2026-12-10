import DungeonBossLinks from "@/games/wow-forever/components/dungeons/DungeonBossLinks";
import { DETAIL_SECTION } from "@/games/wow-forever/components/food/detail/detailStyles";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { DUNGEON_SECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonPageConfig";
import { bossCountText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeDungeon";
import { dungeonSections } from "@mygamingassistant/api-client/wow/lib/dungeons/dungeonSections";
import type { Dungeon } from "@mygamingassistant/api-client/wow/types/dungeons/dungeon";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";

/**
 * The bosses, each jumping to its section (the link is shareable): in the order the game lists them, or for a
 * dungeon run in parts (Lower / Upper Blackrock Spire) part by part under each part's name.
 */
export default function DungeonBossNav({ dungeon }: { dungeon: Pick<Dungeon, "instanceId" | "bosses"> }) {
  const sections = dungeonSections(dungeon);
  const starts = sections.map((_, i) => 1 + sections.slice(0, i).reduce((n, section) => n + section.bosses.length, 0));
  return (
    <nav aria-label="Bosses" className={DETAIL_SECTION}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">{bossCountText(dungeon.bosses.length)}</h2>
        <ProvenanceBadge provenance={PROVENANCE.client} />
      </div>
      {sections.length === 0 ? <DungeonBossLinks bosses={dungeon.bosses} start={1} /> : null}
      {sections.length > 0 ? (
        <>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {DUNGEON_SECTIONS_COPY.note} <ProvenanceBadge provenance={PROVENANCE.classic} />
          </p>
          {sections.map((section, i) => (
            <section key={section.name} aria-label={section.name} data-testid="dungeon-boss-part" className="space-y-1">
              <h3 className="text-sm font-semibold">{section.name}</h3>
              <DungeonBossLinks bosses={section.bosses} start={starts[i]} />
            </section>
          ))}
        </>
      ) : null}
    </nav>
  );
}
