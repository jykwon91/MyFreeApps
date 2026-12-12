import { useState } from "react";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import GatheringZoneRow from "@/games/wow-forever/components/gathering/GatheringZoneRow";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import type { GatheringZone } from "@mygamingassistant/api-client/wow/types/gathering/gatheringZone";
import type { ResolvedNode } from "@mygamingassistant/api-client/wow/types/gathering/resolvedNode";

interface GatheringBandCardProps {
  /** "70–115". */
  skillRange: string;
  nodes: readonly ResolvedNode[];
  zones: readonly GatheringZone[];
  tip?: string;
  current: boolean;
}

/** One stretch of the leveling route: what to gather, the skill each needs, and the zones with the most of it. */
export default function GatheringBandCard({ skillRange, nodes, zones, tip, current }: GatheringBandCardProps) {
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? current;
  return (
    <li
      aria-current={current ? "step" : undefined}
      className={clsx("space-y-2 rounded-xl border-2 bg-card p-3", current && "border-[#F2C94C] bg-[#F2C94C]/10")}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-bold tabular-nums">Skill {skillRange}</h3>
        {current ? <span className="rounded-full bg-[#F2C94C] px-2 py-0.5 text-xs font-bold text-slate-900">You are here</span> : null}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {nodes.map((n) => (
          <li key={n.node.node} className="flex items-center gap-1.5 text-sm">
            <GameIcon icon={itemIcon(n.node.itemId)} size={24} alt="" />
            <span className="font-medium">{n.node.name}</span>
            <span className="text-xs text-muted-foreground">at {n.thresholds.orange}</span>
          </li>
        ))}
      </ul>
      {tip ? <p className="text-sm text-muted-foreground">{tip}</p> : null}
      {zones.length === 0 ? (
        <p className="text-sm text-muted-foreground">No zone on your side has enough of these to be worth the trip.</p>
      ) : (
        <>
          <button
            type="button"
            aria-expanded={open}
            aria-label={`${open ? "Hide" : "Show"} zones for skill ${skillRange}`}
            onClick={() => setChosen(!open)}
            className="flex min-h-[44px] w-full items-center gap-1 border-t text-sm font-medium"
          >
            Best zones
            <ChevronDown className={clsx("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden />
          </button>
          {open ? (
            <ol className="divide-y rounded-lg border bg-card" aria-label={`Best zones for skill ${skillRange}`}>
              {zones.map((zone) => (
                <GatheringZoneRow key={zone.zoneId} zone={zone} />
              ))}
            </ol>
          ) : null}
        </>
      )}
    </li>
  );
}
