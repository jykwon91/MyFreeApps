import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import EntriesView from "@/features/entries/EntriesView";

const SKELETON_ROWS = 3;
const HEADING_ID = "recent-heading";

interface RecentEntriesProps {
  entries: readonly Entry[] | undefined;
  lists: readonly QuickList[];
  listsById: ReadonlyMap<string, QuickList>;
  stalledIds: ReadonlySet<string>;
  isLoading: boolean;
  isError: boolean;
  isRetrying: boolean;
  onRetry: () => void;
  /** What the error says when nothing loaded: the notes, or the lists their chips need. */
  loadFailedMessage: string;
}

/** "Just captured": the newest notes on every list, a new one at the top the moment it's saved. */
export default function RecentEntries(props: RecentEntriesProps) {
  return (
    <section aria-labelledby={HEADING_ID} className="space-y-2">
      <h2 id={HEADING_ID} className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {CAPTURE_COPY.recentHeading}
      </h2>
      <EntriesView
        {...props}
        label={CAPTURE_COPY.recentHeading}
        loadingLabel={CAPTURE_COPY.loadingRecent}
        skeletonRows={SKELETON_ROWS}
        empty={<p className="py-4 text-sm text-muted-foreground">{CAPTURE_COPY.recentEmpty}</p>}
        removesOnMove={false}
      />
    </section>
  );
}
