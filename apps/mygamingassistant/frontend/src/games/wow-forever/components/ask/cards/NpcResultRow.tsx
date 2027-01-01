import clsx from "clsx";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { npcDetailLine, npcRouteLine, npcTitleText } from "@mygamingassistant/api-client/wow/lib/ask/askCardText";
import { poiProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/poiProvenance";
import type { AskNpcRow } from "@mygamingassistant/api-client/wow/types/ask/askNpcRow";

interface NpcResultRowProps {
  row: AskNpcRow;
  selected: boolean;
  onToggle: (poiId: string) => void;
}

/** One numbered NPC: pick it to see it on the card's map and get "Route there". */
export default function NpcResultRow({ row, selected, onToggle }: NpcResultRowProps) {
  const routeLine = npcRouteLine(row);
  return (
    <li className="flex items-center gap-2">
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onToggle(row.poiId)}
        className={clsx(
          "flex min-h-[44px] flex-1 items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          selected ? "bg-primary/10 ring-1 ring-primary" : "hover:bg-muted/50",
        )}
      >
        <span
          aria-hidden
          className={clsx(
            "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold",
            selected ? "bg-red-600 text-white" : "bg-amber-400 text-black",
          )}
        >
          {row.n}
        </span>
        <span className="min-w-0">
          <span className="block font-medium">
            {row.name}
            {row.title ? <span className="font-normal text-muted-foreground">{` ${npcTitleText(row)}`}</span> : null}
          </span>
          <span className="block text-xs text-muted-foreground">{npcDetailLine(row)}</span>
          {routeLine ? <span className="block text-xs text-muted-foreground">{routeLine}</span> : null}
        </span>
      </button>
      <ProvenanceBadge {...poiProvenance(row)} />
    </li>
  );
}
