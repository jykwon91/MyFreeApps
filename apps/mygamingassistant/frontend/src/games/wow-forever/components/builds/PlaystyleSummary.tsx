import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import type { Playstyle } from "@mygamingassistant/api-client/wow/types/builds/playstyle";

/** What the picked playstyle does, what it costs, and which stats it looks for. */
export default function PlaystyleSummary({ playstyle }: { playstyle: Playstyle }) {
  return (
    <div data-testid="playstyle-summary" className="rounded-xl border bg-card p-4 space-y-2 text-sm">
      <p>{playstyle.summary}</p>
      <p className="text-muted-foreground">{BUILDS_COPY.giveUp(playstyle.tradeoff)}</p>
      <p className="text-muted-foreground">{BUILDS_COPY.looksFor(playstyle.priority)}</p>
    </div>
  );
}
