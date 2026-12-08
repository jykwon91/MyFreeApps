import { useQuestsDone } from "@mygamingassistant/api-client/wow/hooks/useQuestsDone";
import { idsDoneWith, idsUndoneWith, questLineStatus, withImpliedSteps } from "@mygamingassistant/api-client/wow/lib/dungeons/questLineProgress";
import { questStepState } from "@mygamingassistant/api-client/wow/lib/dungeons/questStepState";
import type { QuestLine } from "@mygamingassistant/api-client/wow/types/dungeons/questLine";
import type { QuestPickup } from "@mygamingassistant/api-client/wow/types/dungeons/questPickup";
import { useToast } from "@platform/mobile";
import { useCallback } from "react";
import { BEFORE_YOU_GO_MESSAGES } from "../../../constants/wowDungeons";
import { useTickAnnouncement } from "../checklists/useTickAnnouncement";

export interface QuestLineTicks {
  /** Ticks (and the steps before it) or unticks (and the steps after it) one step; one done on Battle.net is left alone. */
  toggleStep: (line: QuestLine, index: number) => void;
  /** Clears the ticks made by hand on these steps, with an Undo that puts back just those. */
  clearManual: (steps: readonly QuestPickup[]) => void;
}

/**
 * The dungeon page's tick actions on the one saved list of done quests (the same store every dungeon page and the quest screens
 * under it read). `battleNet` is what Battle.net says is done: those steps are never changed here and never counted.
 */
export function useQuestLineTicks(battleNet: ReadonlySet<number>): QuestLineTicks {
  const { done, setDone } = useQuestsDone();
  const { showToast } = useToast();
  const announce = useTickAnnouncement();

  const toggleStep = useCallback(
    (line: QuestLine, index: number) => {
      const step = line.steps[index];
      const state = questStepState(step.id, done, battleNet);
      if (state === "battleNet") return;
      if (state === "open") {
        const ids = idsDoneWith(line, index);
        setDone(ids, true);
        const nowDone = new Set([...done, ...battleNet, ...ids]);
        const next = questLineStatus(line, withImpliedSteps(line, new Set(line.steps.map((each) => each.id).filter((id) => nowDone.has(id))))).nextIndex;
        announce(BEFORE_YOU_GO_MESSAGES.stepTicked(index + 1, next === null ? null : BEFORE_YOU_GO_MESSAGES.nextStep(next + 1, line.steps.length, line.steps[next].title)));
        return;
      }
      const ids = idsUndoneWith(line, index);
      // Only the ticks you can see go: a step Battle.net did stays ticked.
      const cleared = ids.filter((id) => questStepState(id, done, battleNet) === "manual").length;
      const undo = setDone(ids, false);
      announce(BEFORE_YOU_GO_MESSAGES.stepUnticked(index + 1));
      // Unticking a step also unticks the ones after it: say so, and let it be taken back.
      if (cleared > 1) showToast(BEFORE_YOU_GO_MESSAGES.unticked(cleared), "success", { label: BEFORE_YOU_GO_MESSAGES.clearUndo, accessibilityHint: BEFORE_YOU_GO_MESSAGES.clearUndoHint, onPress: undo });
    },
    [announce, battleNet, done, setDone, showToast],
  );

  const clearManual = useCallback(
    (steps: readonly QuestPickup[]) => {
      const ticked = steps.filter((step) => questStepState(step.id, done, battleNet) === "manual").map((step) => step.id);
      const undo = setDone(ticked, false);
      showToast(BEFORE_YOU_GO_MESSAGES.cleared(ticked.length), "success", { label: BEFORE_YOU_GO_MESSAGES.clearUndo, accessibilityHint: BEFORE_YOU_GO_MESSAGES.clearUndoHint, onPress: undo });
    },
    [battleNet, done, setDone, showToast],
  );

  return { toggleStep, clearManual };
}
