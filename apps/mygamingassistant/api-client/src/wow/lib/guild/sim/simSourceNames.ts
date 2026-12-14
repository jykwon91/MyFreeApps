import { GUILD_SIM_TEXT, SIM_NOTE_NAME_LIMIT } from "../../../data/guild/guildSimConfig";
import type { SimEffect } from "../../../types/guild/sim/simEffect";

/** The items the effects are on, for a one-line summary: "A, B, C and 2 more". */
export function simSourceNames(effects: readonly SimEffect[]): string {
  const sources = [...new Set(effects.map((effect) => effect.source))];
  const shown = sources.slice(0, SIM_NOTE_NAME_LIMIT).join(", ");
  const rest = sources.length - SIM_NOTE_NAME_LIMIT;
  return rest > 0 ? `${shown} ${GUILD_SIM_TEXT.andMore(rest)}` : shown;
}
