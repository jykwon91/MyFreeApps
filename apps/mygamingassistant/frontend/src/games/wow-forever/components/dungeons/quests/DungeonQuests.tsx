import DungeonQuestRow from "@/games/wow-forever/components/dungeons/quests/DungeonQuestRow";
import { DETAIL_SECTION } from "@/games/wow-forever/components/food/detail/detailStyles";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import { DUNGEON_QUESTS_EMPTY } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonPageConfig";
import { PLAYER_FACTION_OPTIONS } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { questsForFaction } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import type { Dungeon } from "@mygamingassistant/api-client/wow/types/dungeons/dungeon";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";

const FACTION_LABEL = "Quests for";

/**
 * The dungeon's quests for your faction (the World Map's saved faction):
 * the ones filed under it and the ones with an objective only found inside.
 * With none at all, just the empty line (no faction toggle over nothing).
 */
export default function DungeonQuests({ dungeon }: { dungeon: Pick<Dungeon, "quests"> }) {
  const [player, setPlayer] = usePlayerSettings();
  const shown = questsForFaction(dungeon.quests, player.faction);
  return (
    <section aria-labelledby="dungeon-quests" className={DETAIL_SECTION} data-testid="dungeon-quests">
      <h2 id="dungeon-quests" className="font-semibold">
        Quests
      </h2>
      {dungeon.quests.length > 0 ? (
        <>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            Every quest here is in the Forever game files <ProvenanceBadge provenance={PROVENANCE.client} />
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-xs font-medium text-muted-foreground">{FACTION_LABEL}</span>
            <SegmentedToggle
              label={FACTION_LABEL}
              options={PLAYER_FACTION_OPTIONS}
              value={player.faction}
              onChange={(faction) => setPlayer({ faction })}
            />
          </div>
        </>
      ) : null}
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {dungeon.quests.length === 0 ? DUNGEON_QUESTS_EMPTY.none : DUNGEON_QUESTS_EMPTY.noneForFaction}
        </p>
      ) : (
        <ul>
          {shown.map((q) => (
            <DungeonQuestRow key={q.id} quest={q} />
          ))}
        </ul>
      )}
    </section>
  );
}
