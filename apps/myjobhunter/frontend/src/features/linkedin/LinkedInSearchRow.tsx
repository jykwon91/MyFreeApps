import { useId } from "react";
import { ExternalLink as ExternalLinkIcon } from "lucide-react";
import { LINKEDIN_SEARCH_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInSearchMessages";
import type { LinkedInSearchRowProps } from "@/types/linkedin/linkedin-search-row-props";

const ACTION_CLASS = "inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 text-xs border border-input rounded-md shrink-0";

/** One search: its words, editable, and the link that opens them on LinkedIn in a new tab. */
export default function LinkedInSearchRow({ search, onChange }: LinkedInSearchRowProps) {
  const id = useId();
  const content = (
    <>
      <ExternalLinkIcon size={12} aria-hidden="true" />
      {MESSAGES.search}
    </>
  );
  return (
    <li className="space-y-1">
      <label htmlFor={id} className="block text-xs font-medium text-muted-foreground">{search.label}</label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="text"
          autoComplete="off"
          value={search.keywords}
          onChange={(event) => onChange(search.id, event.target.value)}
          className="flex-1 min-w-0 min-h-[44px] border rounded-md px-3 py-2 text-sm bg-background"
        />
        {search.url ? (
          <a href={search.url} target="_blank" rel="noopener noreferrer" aria-label={MESSAGES.searchFor(search.label)} className={`${ACTION_CLASS} hover:bg-muted`}>
            {content}
          </a>
        ) : (
          <button type="button" disabled aria-label={MESSAGES.searchFor(search.label)} className={`${ACTION_CLASS} opacity-50`}>
            {content}
          </button>
        )}
      </div>
    </li>
  );
}
