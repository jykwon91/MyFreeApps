import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import GuildSimNotCompared from "@/games/wow-forever/components/guild/GuildSimNotCompared";
import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import { memberFullName } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import { simNoteText } from "@mygamingassistant/api-client/wow/lib/guild/sim/simNoteText";
import type { GuildHelpMember } from "@mygamingassistant/api-client/wow/types/guild/guildHelpMember";
import type { SimMemberNote } from "@mygamingassistant/api-client/wow/types/guild/sim/simMemberNote";

interface GuildSimNotesProps {
  notes: readonly SimMemberNote[];
  members: readonly GuildHelpMember[];
}

/** Who is on quick picks and why, or what a simulation left out. More than one starts closed. */
export default function GuildSimNotes({ notes, members }: GuildSimNotesProps) {
  const [open, setOpen] = useState(false);
  if (notes.length === 0) return null;
  const names = new Map(members.map((member) => [member.slug, memberFullName(member)]));
  const collapsible = notes.length > 1;
  const memberCount = new Set(notes.map((note) => note.slug)).size;
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <div className="space-y-1 text-sm text-muted-foreground" data-testid="help-sim-notes">
      {collapsible && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-md border px-3 text-left font-medium"
        >
          <Chevron className="h-4 w-4 shrink-0" aria-hidden />
          {GUILD_SIM_TEXT.notesSummary(memberCount)}
        </button>
      )}
      {(!collapsible || open) && (
        <ul className="space-y-1">
          {notes.map((note) => (
            <li key={`${note.slug}-${note.kind}`} className="break-words">
              <span className="font-medium text-foreground">{names.get(note.slug)}</span>:{" "}
              {note.kind === "notCompared" ? (
                <>
                  {GUILD_SIM_TEXT.notComparedNote}
                  {note.slots.map((slot) => (
                    <GuildSimNotCompared key={slot.label} label={slot.label} crafts={slot.crafts} />
                  ))}
                </>
              ) : (
                simNoteText(note)
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
