import { MapPin, ScrollText } from "lucide-react";
import { Link } from "react-router-dom";
import PickupRow from "@/games/wow-forever/components/dungeons/beforeYouGo/PickupRow";
import QuestLineStatusLine from "@/games/wow-forever/components/dungeons/beforeYouGo/QuestLineStatusLine";
import { DETAIL_CHIP, DETAIL_LINK } from "@/games/wow-forever/components/food/detail/detailStyles";
import { showUndoToast } from "@/games/wow-forever/lib/checklists/showUndoToast";
import { BEFORE_YOU_GO_COPY } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonPageConfig";
import { questClassesText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { idsDoneWith, idsUndoneWith, questLineStatus, withImpliedSteps } from "@mygamingassistant/api-client/wow/lib/dungeons/questLineProgress";
import { questStepState } from "@mygamingassistant/api-client/wow/lib/dungeons/questStepState";
import { continentPickupLinks } from "@mygamingassistant/api-client/wow/lib/dungeons/questPickupsMapLinks";
import type { QuestLine } from "@mygamingassistant/api-client/wow/types/dungeons/questLine";
import type { WorldZone } from "@mygamingassistant/api-client/wow/types/worldMap";
import { questSkillText } from "@mygamingassistant/api-client/wow/lib/dungeons/questSkill";

interface QuestLineCardProps {
  line: QuestLine;
  zones: readonly WorldZone[];
  /** Ticked here (this browser). */
  done: ReadonlySet<number>;
  /** Completed on Battle.net (empty without a character). */
  battleNet: ReadonlySet<number>;
  /** Ticks or unticks quests; what it returns takes the change back. */
  setDone: (ids: readonly number[], value: boolean) => () => void;
}

/**
 * One line: its dungeon quest(s) (and class), where you are in it, a World Map
 * link marking its givers, then each step with a done checkbox. A step done on
 * Battle.net is ticked and stays ticked; where you are counts the steps before
 * any done step as done.
 */
export default function QuestLineCard({ line, zones, done, battleNet, setDone }: QuestLineCardProps) {
  const links = continentPickupLinks(line.steps, zones);
  const isDone = (id: number) => questStepState(id, done, battleNet) !== "open";
  const status = questLineStatus(line, withImpliedSteps(line, new Set(line.steps.map((s) => s.id).filter(isDone))));
  const toggle = (index: number) => {
    const ticked = questStepState(line.steps[index].id, done, battleNet) === "manual";
    if (!ticked) {
      setDone(idsDoneWith(line, index), true);
      return;
    }
    const ids = idsUndoneWith(line, index);
    // Only the ticks you can see go: a step Battle.net did stays ticked.
    const cleared = ids.filter((id) => questStepState(id, done, battleNet) === "manual").length;
    const undo = setDone(ids, false);
    // Unticking a step also unticks the ones after it: say so, and let it be taken back.
    if (cleared > 1) showUndoToast(BEFORE_YOU_GO_COPY.unticked(cleared), undo);
  };
  return (
    <div className="space-y-1.5 rounded-lg border p-3" data-testid="quest-line" data-quest-id={line.id}>
      <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        <ScrollText className="h-4 w-4 text-primary" aria-hidden />
        {line.titles.join(" · ")}
        {line.classes.length > 0 ? <span className={DETAIL_CHIP}>{BEFORE_YOU_GO_COPY.classOnly(questClassesText(line))}</span> : null}
        {line.skill ? <span className={DETAIL_CHIP} data-testid="quest-line-skill">{BEFORE_YOU_GO_COPY.skillOnly(questSkillText(line.skill))}</span> : null}
        {line.steps.length > 1 ? (
          <span className="font-normal text-muted-foreground">· {BEFORE_YOU_GO_COPY.steps(line.steps.length)}</span>
        ) : null}
      </h3>
      <QuestLineStatusLine line={line} status={status} />
      {links.map((link) => (
        <Link key={link.mapName} to={link.href} className={DETAIL_LINK} data-testid="quest-line-map-link">
          <MapPin className="h-4 w-4" aria-hidden />
          {BEFORE_YOU_GO_COPY.showLine(link.count, link.mapName)}
        </Link>
      ))}
      <ol className="space-y-0.5">
        {line.steps.map((step, i) => (
          <PickupRow
            key={step.id}
            pickup={step}
            step={i + 1}
            done={isDone(step.id)}
            fromBattleNet={questStepState(step.id, done, battleNet) === "battleNet"}
            next={status.nextIndex === i}
            onToggle={() => toggle(i)}
          />
        ))}
      </ol>
    </div>
  );
}
