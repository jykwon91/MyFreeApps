import { Trophy } from "lucide-react";
import { AlertBox } from "@platform/ui";
import ItemIcon from "@/games/wow-forever/components/shared/ItemIcon";
import RankedItemRow from "@/games/wow-forever/components/compare/RankedItemRow";
import ScoreBreakdownTable from "@/games/wow-forever/components/compare/ScoreBreakdownTable";
import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { compareHeadline } from "@mygamingassistant/api-client/wow/lib/compare/compareHeadline";
import type { CompareResult } from "@mygamingassistant/api-client/wow/scoring/scoreTypes";

interface CompareResultPanelProps {
  result: CompareResult;
  weightsLabel: string;
}

export default function CompareResultPanel({ result, weightsLabel }: CompareResultPanelProps) {
  if (!result.ready) {
    return (
      <section aria-label={COMPARE_COPY.resultLabel} className="rounded-xl border border-dashed bg-card p-6 text-center">
        <p className="text-sm text-muted-foreground">
          {COMPARE_COPY.resultEmpty}
        </p>
      </section>
    );
  }

  return (
    <section aria-label={COMPARE_COPY.resultLabel} aria-live="polite" className="rounded-xl border bg-card p-4 space-y-4">
      <div className="flex items-start gap-3">
        <Trophy className="h-6 w-6 text-primary shrink-0" aria-hidden />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">
            {result.winner?.origin ? <ItemIcon itemId={result.winner.origin.itemId} size={24} /> : null}
            {compareHeadline(result)}
          </h2>
          {result.why.map((line) => (
            <p key={line} className="text-sm">
              {line}
            </p>
          ))}
          <p className="text-xs text-muted-foreground">{COMPARE_COPY.weightsLine(weightsLabel)}</p>
        </div>
      </div>
      {result.warnings.map((w) => (
        <AlertBox key={w} variant="warning">
          {w}
        </AlertBox>
      ))}
      {result.notes.map((n) => (
        <AlertBox key={n} variant="info">
          {n}
        </AlertBox>
      ))}
      <ol className="space-y-3">
        {result.ranked.map((entry, i) => (
          <RankedItemRow key={entry.item.id} entry={entry} rank={i + 1} />
        ))}
      </ol>
      <ScoreBreakdownTable ranked={result.ranked} breakdown={result.breakdown} />
    </section>
  );
}
