import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { DOWNRANK_AMOUNT_WORD, DOWNRANK_PROVENANCE_DETAIL } from "@mygamingassistant/api-client/wow/data/downrank/downrankLabels";
import type { DownrankKind } from "@mygamingassistant/api-client/wow/types/downrank/downrankKind";
import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";

interface DownrankFormulaNoteProps {
  kind: DownrankKind;
  lowLevelPenalty: boolean;
  onLowLevelPenaltyChange: (on: boolean) => void;
}

/** How the numbers are worked out, in plain words, with where each part comes from. */
export default function DownrankFormulaNote({ kind, lowLevelPenalty, onLowLevelPenaltyChange }: DownrankFormulaNoteProps) {
  const word = DOWNRANK_AMOUNT_WORD[kind];
  return (
    <section className="rounded-xl border bg-card p-3 sm:p-4 space-y-2 text-sm" aria-labelledby="downrank-formula-title">
      <h2 id="downrank-formula-title" className="font-semibold">{DOWNRANK_COPY.formulaHeading}</h2>
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          {DOWNRANK_COPY.formulaShare(word)}{" "}
          <ProvenanceBadge provenance="client" detail={DOWNRANK_PROVENANCE_DETAIL.gameFiles} />
        </li>
        <li>
          {DOWNRANK_COPY.formulaLowLevel}{" "}
          <ProvenanceBadge provenance="classic" detail={DOWNRANK_PROVENANCE_DETAIL.classicRules} />{" "}
          <ProvenanceBadge provenance="unconfirmed" detail={DOWNRANK_PROVENANCE_DETAIL.lowLevel} />
        </li>
        <li>
          {DOWNRANK_COPY.formulaPastMax}{" "}
          <ProvenanceBadge provenance="classic" detail={DOWNRANK_PROVENANCE_DETAIL.classicRules} />
        </li>
        <li>
          {DOWNRANK_COPY.formulaPerSecond(word)}
        </li>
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
