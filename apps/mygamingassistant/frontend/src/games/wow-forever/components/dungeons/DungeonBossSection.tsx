import BossLootRow from "@/games/wow-forever/components/dungeons/BossLootRow";
import { DETAIL_SECTION } from "@/games/wow-forever/components/food/detail/detailStyles";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { DUNGEON_LOOT_EMPTY } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonPageConfig";
import { bossAnchorId } from "@mygamingassistant/api-client/wow/lib/dungeons/dungeonHref";
import type { DungeonBoss } from "@mygamingassistant/api-client/wow/types/dungeons/dungeonBoss";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";

interface DungeonBossSectionProps {
  boss: DungeonBoss;
  order: number;
  /** Its part of a split dungeon (Upper Blackrock Spire); null when the dungeon isn't split. */
  section: string | null;
}

/** One boss, in the order the dungeon lists them, the part of the dungeon it's in, and what it drops. Its id is the `#boss-…` deep link. */
export default function DungeonBossSection({ boss, order, section }: DungeonBossSectionProps) {
  const headingId = `${bossAnchorId(boss.slug)}-title`;
  return (
    <section id={bossAnchorId(boss.slug)} aria-labelledby={headingId} className={`${DETAIL_SECTION} scroll-mt-4`}>
      <h2 id={headingId} className="text-lg font-semibold">
        <span className="text-muted-foreground tabular-nums">{order}.</span> {boss.name}
      </h2>
      {section ? (
        <p className="text-sm text-muted-foreground" data-testid="dungeon-boss-section-part">
          {section}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
        Drops <ProvenanceBadge provenance={PROVENANCE.noSource} />
      </div>
      {boss.loot === null ? <p className="text-sm text-muted-foreground">{DUNGEON_LOOT_EMPTY.noList}</p> : null}
      {boss.loot !== null && boss.loot.length === 0 ? (
        <p className="text-sm text-muted-foreground">{DUNGEON_LOOT_EMPTY.notInForever}</p>
      ) : null}
      {boss.loot !== null && boss.loot.length > 0 ? (
        <ul className="divide-y">
          {boss.loot.map((item) => (
            <BossLootRow key={item.id} item={item} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
