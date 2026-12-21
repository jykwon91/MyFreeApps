import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import type { RankedItem } from "@mygamingassistant/api-client/wow/scoring/scoreTypes";

export default function RankedItemRow({ entry, rank }: { entry: RankedItem; rank: number }) {
  const width = `${Math.max(0, Math.min(100, entry.pctOfBest))}%`;
  return (
    <li className="space-y-1">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium truncate">
          {rank}.{" "}
          {entry.item.origin ? <ItemNameLink itemId={entry.item.origin.itemId} name={entry.item.name} withIcon /> : entry.item.name}
        </span>
        <span className="whitespace-nowrap text-muted-foreground">
          {COMPARE_COPY.rankedScore(entry.score.total, entry.pctOfBest)}
        </span>
      </div>
      <div className="h-2 rounded-full bg-muted/40" aria-hidden>
        <div className="h-2 rounded-full bg-primary" style={{ width }} />
      </div>
      {entry.score.notes.map((note) => (
        <p key={note} className="text-xs text-orange-700 dark:text-orange-300">
          {note}
        </p>
      ))}
    </li>
  );
}
