import DungeonFactRow from "@/games/wow-forever/components/dungeons/DungeonFactRow";
import { DETAIL_SECTION } from "@/games/wow-forever/components/food/detail/detailStyles";
import { FOREVER_DUNGEON_COPY } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonPageConfig";
import { entryText, groupSizeText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeDungeon";
import type { Dungeon } from "@mygamingassistant/api-client/wow/types/dungeons/dungeon";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { instanceLevelText } from "@mygamingassistant/api-client/wow/worldMap/levels";

/** "When can I do it?": the dungeon's level, the level its door lets you in at, group size and keys. */
export default function DungeonWhen({ dungeon }: { dungeon: Dungeon }) {
  return (
    <section aria-labelledby="dungeon-when" className={DETAIL_SECTION}>
      <h2 id="dungeon-when" className="font-semibold">
        When you can go
      </h2>
      <dl className="space-y-2">
        <DungeonFactRow label="Recommended level" provenance={PROVENANCE.client}>
          {instanceLevelText(dungeon)}
        </DungeonFactRow>
        {dungeon.requiredLevel !== null ? (
          <DungeonFactRow label="Lowest level to go in" provenance={PROVENANCE.noSource}>
            Level {dungeon.requiredLevel}
          </DungeonFactRow>
        ) : (
          <DungeonFactRow label="Lowest level to go in">{FOREVER_DUNGEON_COPY.notKnown}</DungeonFactRow>
        )}
        {dungeon.maxPlayers !== null ? (
          <DungeonFactRow label="Group size" provenance={PROVENANCE.client}>
            {groupSizeText(dungeon.maxPlayers)}
          </DungeonFactRow>
        ) : null}
        {dungeon.entryRequirements !== null ? (
          <DungeonFactRow label="Key or attunement to go in" provenance={PROVENANCE.noSource}>
            {entryText(dungeon.entryRequirements)}
          </DungeonFactRow>
        ) : (
          <DungeonFactRow label="Key or attunement to go in">{FOREVER_DUNGEON_COPY.notKnown}</DungeonFactRow>
        )}
        {dungeon.lockedDoorKeys.length > 0 ? (
          <DungeonFactRow label="Locked doors inside open with" provenance={PROVENANCE.noSource}>
            {dungeon.lockedDoorKeys.join(", ")}
          </DungeonFactRow>
        ) : null}
      </dl>
    </section>
  );
}
