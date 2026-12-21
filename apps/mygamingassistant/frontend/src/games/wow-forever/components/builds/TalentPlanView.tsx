import { Link } from "react-router-dom";
import TalentPointLine from "@/games/wow-forever/components/builds/TalentPointLine";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { nextTalentPoints } from "@mygamingassistant/api-client/wow/lib/builds/nextTalentPoints";
import { talentPlanLink } from "@mygamingassistant/api-client/wow/lib/builds/talentPlanLink";
import type { TalentBuildPreset } from "@mygamingassistant/api-client/wow/types/builds/talentBuildPreset";
import type { TalentPlan } from "@mygamingassistant/api-client/wow/types/builds/talentPlan";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";

interface TalentPlanViewProps {
  classId: WowClassId;
  preset: TalentBuildPreset;
  plan: TalentPlan;
  level: number | null;
}

/** A suggested build: the next points at your level, the whole order, and a link into the calculator. */
export default function TalentPlanView({ classId, preset, plan, level }: TalentPlanViewProps) {
  const next = nextTalentPoints(plan.points, level);
  return (
    <div data-testid="talent-plan" className="rounded-xl border bg-card p-4 space-y-3">
      <div className="space-y-1">
        <h3 className="font-semibold">{preset.title}</h3>
        <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
          <span>{BUILDS_COPY.suggestionNote}</span>
          <ProvenanceBadge provenance={PROVENANCE.unconfirmed} />
        </p>
        <p className="text-sm">{preset.note}</p>
      </div>
      {next.length > 0 ? (
        <div className="space-y-1">
          <h4 className="text-sm font-medium">{level === null ? BUILDS_COPY.firstPoints : BUILDS_COPY.nextPoints(next[0].level)}</h4>
          <ol className="text-sm space-y-0.5" data-testid="next-talent-points">
            {next.map((p) => (
              <TalentPointLine key={p.level} point={p} />
            ))}
          </ol>
        </div>
      ) : null}
      <details className="text-sm">
        <summary className="cursor-pointer min-h-[44px] sm:min-h-0 py-3 sm:py-0">{BUILDS_COPY.wholeBuild}</summary>
        <ol className="mt-2 space-y-0.5">
          {plan.points.map((p) => (
            <TalentPointLine key={p.level} point={p} />
          ))}
        </ol>
      </details>
      <Link to={talentPlanLink(classId, plan)} className="inline-flex min-h-[44px] sm:min-h-[36px] items-center rounded-md border px-3 text-sm hover:bg-muted/40">
        {BUILDS_COPY.openInCalculator}
      </Link>
    </div>
  );
}
