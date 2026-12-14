import { Download, ListChecks, Map as MapIcon, RotateCcw } from "lucide-react";
import { useRef } from "react";
import { Link } from "react-router-dom";
import BattleNetQuestsLine from "@/games/wow-forever/components/dungeons/beforeYouGo/BattleNetQuestsLine";
import QuestLineCard from "@/games/wow-forever/components/dungeons/beforeYouGo/QuestLineCard";
import { DETAIL_LINK, DETAIL_SECTION } from "@/games/wow-forever/components/food/detail/detailStyles";
import { showUndoToast } from "@/games/wow-forever/lib/checklists/showUndoToast";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { DUNGEON_QUESTS_ADDON_PATH } from "@mygamingassistant/api-client/wow/data/dungeonQuestsAddon/dungeonQuestsAddonLink";
import { BEFORE_YOU_GO_COPY } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonPageConfig";
import { NO_QUESTS } from "@mygamingassistant/api-client/wow/data/dungeons/questProgressConfig";
import { useBattleNetQuests } from "@mygamingassistant/api-client/wow/hooks/useBattleNetQuests";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useQuestsDone } from "@mygamingassistant/api-client/wow/hooks/useQuestsDone";
import { questStepState } from "@mygamingassistant/api-client/wow/lib/dungeons/questStepState";
import { questLines } from "@mygamingassistant/api-client/wow/lib/dungeons/questLines";
import { continentPickupLinks } from "@mygamingassistant/api-client/wow/lib/dungeons/questPickupsMapLinks";
import type { Dungeon } from "@mygamingassistant/api-client/wow/types/dungeons/dungeon";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { WorldZone } from "@mygamingassistant/api-client/wow/types/worldMap";

interface DungeonBeforeYouGoProps {
  dungeon: Pick<Dungeon, "quests">;
  zones: readonly WorldZone[];
}

/**
 * Every quest to pick up for the dungeon's quests (your faction — the same
 * saved setting the Quests section toggles): one numbered line per dungeon
 * quest with the quests before it, each with its giver, where, directions and
 * a done checkbox (saved in this browser; quests the saved character completed
 * are ticked from Battle.net), where you are in each line, and World Map links
 * marking every giver. Nothing to pick up = no section.
 */
export default function DungeonBeforeYouGo({ dungeon, zones }: DungeonBeforeYouGoProps) {
  const [player] = usePlayerSettings();
  const { done, setDone } = useQuestsDone();
  const battleNetState = useBattleNetQuests();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const lines = questLines(dungeon.quests, player.faction);
  if (lines.length === 0) return null;
  const steps = lines.flatMap((l) => l.steps);
  const allLinks = continentPickupLinks(steps, zones);
  const battleNet = battleNetState.kind === "ready" ? battleNetState.ids : NO_QUESTS;
  // Only ticks clearing would visibly undo: one Battle.net also has stays ticked anyway.
  const ticked = steps.filter((s) => questStepState(s.id, done, battleNet) === "manual").map((s) => s.id);
  const clearTicks = () => {
    showUndoToast(BEFORE_YOU_GO_COPY.cleared(ticked.length), setDone(ticked, false));
    headingRef.current?.focus(); // the button goes away; keep focus in the section
  };
  return (
    <section aria-labelledby="dungeon-before-you-go" className={DETAIL_SECTION} data-testid="dungeon-before-you-go">
      <h2 id="dungeon-before-you-go" ref={headingRef} tabIndex={-1} className="flex items-center gap-2 font-semibold">
        <ListChecks className="h-5 w-5 text-primary" aria-hidden />
        {BEFORE_YOU_GO_COPY.heading}
      </h2>
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {BEFORE_YOU_GO_COPY.intro} <ProvenanceBadge provenance={PROVENANCE.noSource} />
      </p>
      <BattleNetQuestsLine state={battleNetState} />
      {allLinks.length > 0 ? (
        <ul className="space-y-1">
          {allLinks.map((link) => (
            <li key={link.mapName}>
              <Link to={link.href} className={DETAIL_LINK} data-testid="pickup-all-map-link">
                <MapIcon className="h-4 w-4" aria-hidden />
                {BEFORE_YOU_GO_COPY.showAll(link.count, link.mapName)}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="space-y-3">
        {lines.map((line) => (
          <QuestLineCard key={line.id} line={line} zones={zones} done={done} battleNet={battleNet} setDone={setDone} />
        ))}
      </div>
      {ticked.length > 0 ? (
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm hover:bg-muted"
          onClick={clearTicks}
        >
          <RotateCcw className="h-4 w-4" aria-hidden />
          {BEFORE_YOU_GO_COPY.clear}
        </button>
      ) : null}
      <p className="text-sm">
        <Link to={DUNGEON_QUESTS_ADDON_PATH} className={DETAIL_LINK} data-testid="dungeon-quests-addon-link">
          <Download className="h-4 w-4" aria-hidden />
          {BEFORE_YOU_GO_COPY.addon}
        </Link>
      </p>
    </section>
  );
}
