import clsx from "clsx";
import { RAID_PREP_RAIDS } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepRaids";
import type { RaidPrepKey } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepKey";

/** The open raids, one button each, smallest group first. */
export default function RaidPicker({ raid, onPick }: { raid: RaidPrepKey; onPick: (raid: RaidPrepKey) => void }) {
  return (
    <div role="group" aria-label="Raid size" className="grid gap-2 sm:grid-cols-3">
      {RAID_PREP_RAIDS.map((r) => (
        <button
          key={r.key}
          type="button"
          aria-pressed={r.key === raid}
          onClick={() => onPick(r.key)}
          className={clsx("min-h-11 rounded-xl border p-3 text-left", r.key === raid ? "border-primary bg-primary/10" : "bg-card hover:bg-muted")}
        >
          <span className="block text-xs uppercase text-muted-foreground">{r.size} players</span>
          <span className="block font-semibold">{r.name}</span>
        </button>
      ))}
    </div>
  );
}
