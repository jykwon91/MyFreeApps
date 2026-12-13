import { Link } from "react-router-dom";
import PreBisMapLink from "@/games/wow-forever/components/preBis/PreBisMapLink";
import type { PreBisQuestStep } from "@mygamingassistant/api-client/wow/types/preBis/preBisQuestStep";

function task(step: PreBisQuestStep): string {
  if (step.objectives.length === 0) return "Talk to the turn-in (no kill or collect goal in the data).";
  return step.objectives.map((o) => `${o.name}${o.count > 1 ? ` x${o.count}` : ""}${o.insideDungeon ? " (inside the dungeon)" : ""}`).join(", ");
}

/** A quest chain, step by step: who gives it, what to do, where to turn it in (Classic data). */
export default function PreBisQuestSteps({ steps }: { steps: readonly PreBisQuestStep[] }) {
  return (
    <ol className="list-decimal space-y-2 pl-5" data-testid="pre-bis-quest-steps">
      {steps.map((step) => (
        <li key={step.questId} className="space-y-0.5">
          <Link to={`/wow-forever/quests/${step.questId}`} className="font-medium underline underline-offset-2">
            {step.title}
          </Link>{" "}
          <span>
            (level {step.minLevel}
            {step.instanceId !== null ? ", needs a dungeon group" : ""})
          </span>
          <div>
            Get it: {step.giver ? step.giver.name : "not in the data"}{" "}
            {step.giver?.insideDungeon ? "(inside the dungeon)" : null}
            {step.giver && !step.giver.insideDungeon ? <PreBisMapLink spot={step.giver.spot} /> : null}
          </div>
          <div>Do: {task(step)}</div>
          <div>
            Turn in: {step.turnIn ? step.turnIn.name : "not in the data"} {step.turnIn ? <PreBisMapLink spot={step.turnIn.spot} /> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
