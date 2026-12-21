import { Link } from "react-router-dom";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import PreBisMapLink from "@/games/wow-forever/components/preBis/PreBisMapLink";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { PRE_BIS_PROOF } from "@mygamingassistant/api-client/wow/data/preBis/preBisProofTags";
import { questStepLevelText, questStepTask } from "@mygamingassistant/api-client/wow/lib/preBis/preBisWayText";
import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import type { PreBisQuestStep } from "@mygamingassistant/api-client/wow/types/preBis/preBisQuestStep";

/** A quest chain, step by step: who gives it, what to do, where to turn it in. The badge on a step says whether Forever has the quest; the rest is Classic data. */
export default function PreBisQuestSteps({ steps }: { steps: readonly PreBisQuestStep[] }) {
  return (
    <div className="space-y-1">
      <p>
        {PRE_BIS_COPY.questStepsLead} <ProvenanceBadge {...PRE_BIS_PROOF.questSteps} />
      </p>
    <ol className="list-decimal space-y-2 pl-5" data-testid="pre-bis-quest-steps">
      {steps.map((step) => (
        <li key={step.questId} className="space-y-0.5">
          <Link to={questPageHref(step.questId)} className="font-medium underline underline-offset-2">
            {step.title}
          </Link>{" "}
          <span>{questStepLevelText(step)}</span>{" "}
          <ProvenanceBadge {...step.proof} />
          <div>
            {PRE_BIS_COPY.getIt} {step.giver ? step.giver.name : PRE_BIS_COPY.notInData}{" "}
            {step.giver?.insideDungeon ? PRE_BIS_COPY.insideDungeon : null}
            {step.giver && !step.giver.insideDungeon ? <PreBisMapLink spot={step.giver.spot} /> : null}
          </div>
          <div>
            {PRE_BIS_COPY.doIt} {questStepTask(step)}
          </div>
          <div>
            {PRE_BIS_COPY.turnIn} {step.turnIn ? step.turnIn.name : PRE_BIS_COPY.notInData} {step.turnIn ? <PreBisMapLink spot={step.turnIn.spot} /> : null}
          </div>
        </li>
      ))}
    </ol>
    </div>
  );
}
