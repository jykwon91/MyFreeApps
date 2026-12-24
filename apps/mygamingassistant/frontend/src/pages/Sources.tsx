import { Button } from "@platform/ui";
import { AddSourceForm } from "@/components/sources/AddSourceForm";
import { SourceRow } from "@/components/sources/SourceRow";
import { SourcesListSkeleton } from "@/components/sources/SourcesListSkeleton";
import { useGetSourcesQuery } from "@/store/sourcesApi";

/**
 * YouTube sources: add one, and sync it. Each row follows its own sync job
 * (useSourceSyncJob), so a sync's state shows while it runs and after a reload.
 */
export default function Sources() {
  const { data: sources, isLoading, isError, refetch } = useGetSourcesQuery();

  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold">YouTube Sources</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Add YouTube playlists or channels to automatically ingest lineups.
          Videos with chapter timestamps are parsed; each chapter becomes a
          pending lineup for review.
        </p>
      </div>

      {/* Add source form */}
      <section aria-label="Add source">
        <AddSourceForm onAdded={refetch} />
      </section>

      {/* Source list */}
      <section aria-label="Sources">
        {isLoading && <SourcesListSkeleton />}

        {isError && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-md border border-destructive/30 p-3">
            <p className="text-sm text-destructive flex-1">Failed to load sources.</p>
            <Button variant="secondary" size="sm" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        )}

        {!isLoading && !isError && sources && sources.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No sources yet. Add a YouTube playlist or channel above to get started.
          </p>
        )}

        {!isLoading && !isError && sources && sources.length > 0 && (
          <div className="space-y-3">
            {sources.map((source) => (
              <SourceRow key={source.id} source={source} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
