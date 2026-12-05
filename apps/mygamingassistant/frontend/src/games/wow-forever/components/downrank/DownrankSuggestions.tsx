import MacroCopyButton from "@/games/wow-forever/components/macros/MacroCopyButton";
import { macroLine } from "@mygamingassistant/api-client/wow/lib/downrank/downrankMath";
import type { DownrankBest } from "@mygamingassistant/api-client/wow/types/downrank/downrankBest";
import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";
import { downrankSuggestions } from "@mygamingassistant/api-client/wow/lib/downrank/downrankSuggestions";

interface DownrankSuggestionsProps {
  spellName: string;
  amountWord: string;
  best: DownrankBest;
  /** The first rank's learn level, for "learn it at N" when no rank is learnable yet. */
  firstLevel: number;
}

/** The ranks to use, each with the line that casts it and a copy button. */
export default function DownrankSuggestions({ spellName, amountWord, best, firstLevel }: DownrankSuggestionsProps) {
  const picks = downrankSuggestions(best, amountWord);
  return (
    <section className="rounded-xl border bg-card p-3 sm:p-4 space-y-3" aria-labelledby="downrank-suggested-title" data-testid="downrank-suggestions">
      <h2 id="downrank-suggested-title" className="font-semibold">{DOWNRANK_COPY.suggestedHeading}</h2>
      {picks.length === 0 ? (
        <p className="text-sm text-muted-foreground">{DOWNRANK_COPY.learnSpellAt(spellName, firstLevel)}</p>
      ) : (
        <ul className="space-y-3">
          {picks.map((pick) => {
            const line = macroLine(spellName, pick.rank);
            return (
              <li key={pick.key} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <p className="text-sm">
                    {pick.label}: <span className="font-medium">{DOWNRANK_COPY.rankNumber(pick.rank)}</span>
                  </p>
                  <code className="block break-all rounded bg-muted/40 px-2 py-1 text-sm" data-testid="downrank-macro">
                    {line}
                  </code>
                </div>
                <MacroCopyButton text={line} title={DOWNRANK_COPY.macroTitle(spellName, pick.rank)} />
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        {DOWNRANK_COPY.macroHint}
      </p>
    </section>
  );
}
