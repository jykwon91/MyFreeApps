import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { LIBRARY_NOTE } from "@mygamingassistant/api-client/wow/data/library/libraryCopy";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";

/** Where the list comes from, and what isn't known yet. */
export default function LibraryNote() {
  return (
    <details className="rounded-xl border bg-card p-3 text-sm sm:p-4" data-testid="library-note">
      <summary className="min-h-[44px] cursor-pointer content-center font-medium">{LIBRARY_NOTE.summary}</summary>
      <div className="mt-2 space-y-2 text-muted-foreground">
        <p>
          {LIBRARY_NOTE.filesBefore} <ProvenanceBadge provenance={PROVENANCE.client} />
          {LIBRARY_NOTE.filesAfter}
        </p>
        <p>
          {LIBRARY_NOTE.seenBefore} <ProvenanceBadge provenance={PROVENANCE.seen} />
          {LIBRARY_NOTE.seenAfter}
        </p>
        <p>{LIBRARY_NOTE.unknown}</p>
      </div>
    </details>
  );
}
