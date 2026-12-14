import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import { simAssumedText } from "@mygamingassistant/api-client/wow/lib/guild/sim/simAssumedText";
import type { SimAssumedEffect } from "@mygamingassistant/api-client/wow/types/guild/sim/simAssumedEffect";

interface GuildSimAssumptionsProps {
  /** Says that something is assumed, and about what; always shown. */
  summary: string;
  gained: readonly SimAssumedEffect[];
  lost?: readonly SimAssumedEffect[];
}

/** What a simulated number takes for granted: which effect, what was assumed and where that comes from. */
export default function GuildSimAssumptions({ summary, gained, lost = [] }: GuildSimAssumptionsProps) {
  const [open, setOpen] = useState(false);
  if (gained.length === 0 && lost.length === 0) return null;
  const Chevron = open ? ChevronUp : ChevronDown;
  const entries = [
    ...gained.map((effect) => ({ effect, note: "" })),
    ...lost.map((effect) => ({ effect, note: ` (${GUILD_SIM_TEXT.assumedLost})` })),
  ];
  return (
    <div className="text-xs text-muted-foreground" data-testid="guild-sim-assumed">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-[44px] w-full items-center gap-1 text-left font-medium"
      >
        <Chevron className="h-4 w-4 shrink-0" aria-hidden />
        <span className="min-w-0 break-words">{summary}</span>
      </button>
      {open && (
        <ul className="space-y-1.5 border-l pl-2">
          {entries.map(({ effect, note }) => (
            <li key={`${note}-${effect.slot}-${effect.rule}-${effect.text}`} className="break-words">
              <p>
                <span className="font-medium text-foreground">{effect.source}</span>
                {note}: &ldquo;{effect.text}&rdquo;
              </p>
              <p>{simAssumedText(effect.assumption)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
