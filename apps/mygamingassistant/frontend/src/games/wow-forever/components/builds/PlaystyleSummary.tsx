import type { Playstyle } from "@/games/wow-forever/types/builds/playstyle";

/** What the picked playstyle does, what it costs, and which stats it looks for. */
export default function PlaystyleSummary({ playstyle }: { playstyle: Playstyle }) {
  return (
    <div data-testid="playstyle-summary" className="rounded-xl border bg-card p-4 space-y-2 text-sm">
      <p>{playstyle.summary}</p>
      <p className="text-muted-foreground">What you give up: {playstyle.tradeoff}</p>
      <p className="text-muted-foreground">Looks for, most important first: {playstyle.priority.join(" → ")}.</p>
    </div>
  );
}
