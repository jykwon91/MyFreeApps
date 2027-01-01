import { ROUND_MODE_HIDDEN_PINS } from "@/constants/roundModeMessages";
import type { RoundModeHiddenPins as Props } from "@/types/roundMode/roundModeHiddenPins";

/** Round mode when pins exist but the filters hide every one: says so, names the loadout, and offers the way out. */
export default function RoundModeHiddenPins({ pinCount, loadout, onClearLoadout, onClearFilters }: Props) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-center" role="status">
      <p className="text-muted-foreground">{ROUND_MODE_HIDDEN_PINS.heading(pinCount)}</p>
      {loadout.length > 0 && <p className="text-sm text-muted-foreground">{ROUND_MODE_HIDDEN_PINS.loadoutLine(loadout)}</p>}
      <div className="flex gap-4">
        {loadout.length > 0 && (
          <button type="button" onClick={onClearLoadout} className="text-sm text-primary hover:underline">
            {ROUND_MODE_HIDDEN_PINS.clearLoadout}
          </button>
        )}
        <button type="button" onClick={onClearFilters} className="text-sm text-primary hover:underline">
          {ROUND_MODE_HIDDEN_PINS.clearFilters}
        </button>
      </div>
    </div>
  );
}
