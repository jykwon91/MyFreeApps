import { LoadingButton } from "@platform/ui";
import { AddSourceForm } from "@/components/sources/AddSourceForm";
import { SourceRow } from "@/components/sources/SourceRow";
import { SourcesListSkeleton } from "@/components/sources/SourcesListSkeleton";
import { useGetSourcesQuery } from "@/store/sourcesApi";

/**
 * YouTube sources: add one, and sync it. Each row follows its own sync job
 * (useSourceSyncJob), so a sync's state shows while it runs and after a reload.
 */
export default function Sources() {
  const { data: sources, isLoading, isError, isFetching, refetch } = useGetSourcesQuery();
  // A failed refetch (the list re-reads after every sync) keeps the rows it had.
  const loadFailed = isError && !sources;
  const refreshFailed = isError && sources !== undefined;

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

        {loadFailed && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-md border border-destructive/30 p-3">
            <p className="text-sm text-destructive flex-1">Failed to load sources.</p>
            <LoadingButton
              variant="secondary"
              size="sm"
              onClick={() => refetch()}
              isLoading={isFetching}
              loadingText="Trying again…"
            >
              Try again
            </LoadingButton>
          </div>
        )}

        {refreshFailed && (
          <div
            role="status"
            className="mb-3 flex flex-col sm:flex-row sm:items-center gap-2 rounded-md border border-destructive/30 p-3"
            data-testid="sources-refresh-failed"
          >
            <p className="text-sm text-destructive flex-1">Couldn't refresh the sources. What's shown may be out of date.</p>
            <LoadingButton
              variant="secondary"
              size="sm"
              onClick={() => refetch()}
              isLoading={isFetching}
              loadingText="Trying again…"
            >
              Try again
            </LoadingButton>
          </div>
        )}

        {!isLoading && sources && sources.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No sources yet. Add a YouTube playlist or channel above to get started.
          </p>
        )}

        {!isLoading && sources && sources.length > 0 && (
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
