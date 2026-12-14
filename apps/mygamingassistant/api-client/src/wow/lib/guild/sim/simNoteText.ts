import { GUILD_SIM_TEXT, SIM_NOTE_NAME_LIMIT } from "../../../data/guild/guildSimConfig";
import type { SimMemberNote } from "../../../types/guild/sim/simMemberNote";

/** What a member's note says, after their name. */
export function simNoteText(note: Exclude<SimMemberNote, { kind: "notCompared" }>): string {
  if (note.kind === "uncounted") {
    const rest = note.names.length - SIM_NOTE_NAME_LIMIT;
    const shown = note.names.slice(0, SIM_NOTE_NAME_LIMIT).join(", ");
    return GUILD_SIM_TEXT.uncounted(rest > 0 ? `${shown} ${GUILD_SIM_TEXT.andMore(rest)}` : shown);
  }
  const { reason } = note;
  if (reason.kind === "noResults") return GUILD_SIM_TEXT.noResults;
  if (reason.kind === "wornEffect") return GUILD_SIM_TEXT.wornEffect(reason.name, reason.more);
  return GUILD_SIM_TEXT.ability(reason.name, reason.more);
}
