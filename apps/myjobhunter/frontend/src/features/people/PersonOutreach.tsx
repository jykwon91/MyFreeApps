import { showsFollowUp } from "@myjobhunter/api-client/utils/showsFollowUp";
import type { PersonOutreachProps } from "@/types/people/person-outreach-props";
import PersonFollowUp from "./PersonFollowUp";
import PersonStatusMenu from "./PersonStatusMenu";

/** Where outreach to one person stands, and when to follow up. */
export default function PersonOutreach({ person }: PersonOutreachProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-2">
      <PersonStatusMenu person={person} />
      {showsFollowUp(person) ? <PersonFollowUp person={person} /> : null}
    </div>
  );
}
