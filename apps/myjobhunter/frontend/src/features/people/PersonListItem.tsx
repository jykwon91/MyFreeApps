import { ExternalLink, Mail, Pencil, Trash2 } from "lucide-react";
import { Badge } from "@platform/ui";
import { LINKEDIN_CONNECTION_MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { PERSON_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import { formatPersonRole } from "@myjobhunter/api-client/utils/formatPersonRole";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import { personEmailUrl, personProfileUrl } from "@myjobhunter/api-client/utils/personLinkUrls";
import type { PersonListItemProps } from "@/types/people/person-list-item-props";
import PersonOutreach from "./PersonOutreach";

const ICON_BUTTON_CLASS =
  "inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-md text-muted-foreground hover:bg-muted disabled:opacity-50";

/** One person: name, title, relationship, why them, and how to reach them. Only plain-address mailto and http(s) links open. */
export default function PersonListItem({ person, onEdit, onRemove, isRemoving }: PersonListItemProps) {
  const name = personDisplayName(person);
  const roleLabel = formatPersonRole(person.role);
  const emailUrl = person.email ? personEmailUrl(person.email) : null;
  const profileUrl = person.linkedin_url ? personProfileUrl(person.linkedin_url) : null;

  return (
    <li className="border rounded-lg p-3" data-testid={`person-${person.id}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium truncate">{name}</p>
          {person.title ? <p className="text-xs text-muted-foreground truncate">{person.title}</p> : null}
          {roleLabel || person.is_first_degree ? (
            <div className="flex flex-wrap gap-1">
              {roleLabel ? <Badge label={roleLabel} color="blue" /> : null}
              {person.is_first_degree ? <Badge label={LINKEDIN_CONNECTION_MESSAGES.firstDegree} color="gray" /> : null}
            </div>
          ) : null}
        </div>
        <div className="flex shrink-0">
          <button type="button" onClick={() => onEdit(person)} disabled={isRemoving} aria-label={MESSAGES.editLabel(name)} className={ICON_BUTTON_CLASS}>
            <Pencil size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onRemove(person)}
            disabled={isRemoving}
            aria-label={MESSAGES.removeLabel(name)}
            className={`${ICON_BUTTON_CLASS} hover:text-destructive`}
          >
            <Trash2 size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
      <PersonOutreach person={person} />
      {person.notes ? (
        <p className="text-xs mt-2 line-clamp-2 whitespace-pre-wrap text-muted-foreground">{person.notes}</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs">
        {person.linkedin_url ? (
          profileUrl ? (
            <a
              href={profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={MESSAGES.openProfileLabel(name)}
              className="inline-flex items-center gap-1 min-h-[44px] text-primary hover:underline"
            >
              <ExternalLink size={12} aria-hidden="true" />
              {MESSAGES.openProfile}
            </a>
          ) : (
            <span className="break-all">{person.linkedin_url}</span>
          )
        ) : null}
        {person.email ? (
          emailUrl ? (
            <a href={emailUrl} aria-label={MESSAGES.emailLinkLabel(name)} className="inline-flex items-center gap-1 min-h-[44px] text-primary hover:underline">
              <Mail size={12} aria-hidden="true" />
              {person.email}
            </a>
          ) : (
            <span className="break-all">{person.email}</span>
          )
        ) : null}
      </div>
    </li>
  );
}
