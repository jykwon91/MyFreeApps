import { Link } from "react-router-dom";
import { Badge } from "@platform/ui";
import { LINKEDIN_CONNECTION_MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { formatPersonRole } from "@myjobhunter/api-client/utils/formatPersonRole";
import { formatShortDate } from "@myjobhunter/api-client/utils/formatShortDate";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import type { PersonOutreachProps } from "@/types/people/person-outreach-props";
import PersonOutreach from "./PersonOutreach";

/** One person on the People page: who, where, how they're related, and where outreach stands. */
export default function PeoplePageRow({ person }: PersonOutreachProps) {
  const role = formatPersonRole(person.role);
  return (
    <li className="border rounded-lg p-3" data-testid={`people-row-${person.id}`}>
      <p className="text-sm font-medium truncate">{personDisplayName(person)}</p>
      <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
        <Link to={`/companies/${person.company_id}`} className="inline-flex min-h-[44px] items-center text-primary hover:underline">
          {person.company_name}
        </Link>
        {role ? <span>{role}</span> : null}
        {person.is_first_degree ? <Badge label={LINKEDIN_CONNECTION_MESSAGES.firstDegree} color="gray" /> : null}
        <span>
          {person.status_changed_at ? MESSAGES.lastChange(formatShortDate(person.status_changed_at)) : MESSAGES.neverChanged}
        </span>
      </p>
      <PersonOutreach person={person} />
    </li>
  );
}
