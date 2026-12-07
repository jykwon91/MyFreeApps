import { CHANGES_COPY, changesNote } from "@mygamingassistant/api-client/wow/data/changes/changesCopy";
import { CHANGE_INDEX } from "@mygamingassistant/api-client/wow/data/changes/changeIndex";

/** Which two clients are compared, and what the feed doesn't cover, with the numbers left out. */
export default function ChangeFeedNote() {
  const { intro, points } = changesNote(CHANGE_INDEX);
  return (
    <details className="rounded-xl border bg-card p-3 text-sm sm:p-4" data-testid="change-feed-note">
      <summary className="min-h-[44px] cursor-pointer content-center font-medium">{CHANGES_COPY.noteTitle}</summary>
      <div className="mt-2 space-y-2 text-muted-foreground">
        <p>{intro}</p>
        <ul className="list-disc space-y-1 pl-5">
          {points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </div>
    </details>
  );
}
