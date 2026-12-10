import { DETAIL_LINK } from "@/games/wow-forever/components/food/detail/detailStyles";
import { bossAnchorId } from "@mygamingassistant/api-client/wow/lib/dungeons/dungeonHref";
import type { DungeonBoss } from "@mygamingassistant/api-client/wow/types/dungeons/dungeonBoss";

/** Numbered jump links to bosses' sections, numbered from `start` (a later part of a split dungeon carries on). */
export default function DungeonBossLinks({ bosses, start }: { bosses: readonly DungeonBoss[]; start: number }) {
  return (
    <ol className="grid gap-x-4 sm:grid-cols-2" start={start}>
      {bosses.map((boss, i) => (
        <li key={boss.slug}>
          <a href={`#${bossAnchorId(boss.slug)}`} className={DETAIL_LINK}>
            <span className="text-muted-foreground tabular-nums">{start + i}.</span> {boss.name}
          </a>
        </li>
      ))}
    </ol>
  );
}
