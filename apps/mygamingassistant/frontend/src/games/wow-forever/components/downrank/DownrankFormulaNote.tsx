import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";
import { downrankFormulaPoints } from "@mygamingassistant/api-client/wow/lib/downrank/downrankFormulaPoints";
import type { DownrankKind } from "@mygamingassistant/api-client/wow/types/downrank/downrankKind";

interface DownrankFormulaNoteProps {
  kind: DownrankKind;
  lowLevelPenalty: boolean;
  onLowLevelPenaltyChange: (on: boolean) => void;
}

/** How the numbers are worked out, in plain words, with where each part comes from. */
export default function DownrankFormulaNote({ kind, lowLevelPenalty, onLowLevelPenaltyChange }: DownrankFormulaNoteProps) {
  return (
    <section className="rounded-xl border bg-card p-3 sm:p-4 space-y-2 text-sm" aria-labelledby="downrank-formula-title">
      <h2 id="downrank-formula-title" className="font-semibold">{DOWNRANK_COPY.formulaHeading}</h2>
      <ul className="list-disc pl-5 space-y-1.5">
        {downrankFormulaPoints(kind).map((point) => (
          <li key={point.key}>
            {point.text}
            {point.tags.map((tag) => (
              <span key={tag.provenance}>
                {" "}
                <ProvenanceBadge {...tag} />
              </span>
            ))}
          </li>
        ))}
      </ul>
      <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
        <input
          type="checkbox"
          checked={lowLevelPenalty}
          onChange={(e) => onLowLevelPenaltyChange(e.target.checked)}
          className="h-5 w-5"
        />
        <span>{DOWNRANK_COPY.penaltyLabel}</span>
      </label>
    </section>
  );
}
