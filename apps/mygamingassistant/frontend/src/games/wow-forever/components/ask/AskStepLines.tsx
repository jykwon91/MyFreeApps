import { Loader2 } from "lucide-react";
import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { useStillWorking } from "@mygamingassistant/api-client/wow/hooks/ask/useStillWorking";
import { askPhaseLine } from "@mygamingassistant/api-client/wow/lib/ask/askPhaseLine";
import type { AskPhase } from "@mygamingassistant/api-client/wow/types/ask/askPhase";

interface AskStepLinesProps {
  phase: AskPhase;
  steps: readonly string[];
  busySince: number | null;
  onCancel: () => void;
}

/** What the answer being worked on is doing right now, "Still working…" when it's slow, and Cancel. */
export default function AskStepLines({ phase, steps, busySince, onCancel }: AskStepLinesProps) {
  const late = useStillWorking(busySince);
  const current = askPhaseLine(phase, steps);
  return (
    <div className="space-y-1 text-sm text-muted-foreground" data-testid="ask-steps">
      <ul aria-live="polite" className="space-y-1">
        {steps.map((step, i) => (
          <li key={`${i}-${step}`}>{step}</li>
        ))}
        {current ? (
          <li className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            {current}
          </li>
        ) : null}
        {late ? <li>{ASK_COPY.stillWorking}</li> : null}
      </ul>
      <button
        type="button"
        onClick={onCancel}
        className="min-h-[44px] rounded-md px-3 text-sm font-medium text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {ASK_COPY.cancel}
      </button>
    </div>
  );
}
