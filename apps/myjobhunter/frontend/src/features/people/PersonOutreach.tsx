import { useState } from "react";
import { MessageSquare } from "lucide-react";
import { OUTREACH_DRAFT_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import { showsFollowUp } from "@myjobhunter/api-client/utils/showsFollowUp";
import type { PersonOutreachProps } from "@/types/people/person-outreach-props";
import PersonDraftDialog from "./PersonDraftDialog";
import PersonFollowUp from "./PersonFollowUp";
import PersonStatusMenu from "./PersonStatusMenu";

/** Where outreach to one person stands, when to follow up, and what to write to them. */
export default function PersonOutreach({ person }: PersonOutreachProps) {
  const [isDrafting, setIsDrafting] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-x-2">
      <PersonStatusMenu person={person} />
      {showsFollowUp(person) ? <PersonFollowUp person={person} /> : null}
      <button
        type="button"
        onClick={() => setIsDrafting(true)}
        aria-label={MESSAGES.openLabel(personDisplayName(person))}
        className="inline-flex items-center gap-1 min-h-[44px] rounded-md px-2 text-xs text-primary hover:bg-muted"
      >
        <MessageSquare size={14} aria-hidden="true" />
        {MESSAGES.open}
      </button>
      {isDrafting ? <PersonDraftDialog person={person} onClose={() => setIsDrafting(false)} /> : null}
    </div>
  );
}
