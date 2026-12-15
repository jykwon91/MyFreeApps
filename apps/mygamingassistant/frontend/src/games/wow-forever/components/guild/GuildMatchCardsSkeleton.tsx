/** Three placeholder Help each other cards (header, worn item, best and 2nd best rows), for while they load. */
export default function GuildMatchCardsSkeleton({ testId = "help-cards-skeleton" }: { testId?: string }) {
  return (
    <div className="space-y-2" data-testid={testId}>
      {[1, 2, 3].map((n) => (
        <div key={n} className="rounded-lg border bg-card px-3 py-2 space-y-2">
          <div className="flex min-h-[44px] items-center gap-2">
            <div className="h-5 w-24 rounded bg-muted animate-pulse" />
            <div className="h-5 w-16 rounded-full bg-muted animate-pulse" />
          </div>
          <div className="h-4 w-48 rounded bg-muted animate-pulse" />
          {["best", "second"].map((row) => (
            <div key={row} className="space-y-1.5 border-t pt-2" data-testid="help-skeleton-row">
              <div className="h-4 w-16 rounded bg-muted animate-pulse" />
              <div className="h-4 w-48 rounded bg-muted animate-pulse" />
              <div className="h-11 w-40 rounded bg-muted animate-pulse" />
              <div className="h-4 w-28 rounded bg-muted animate-pulse" />
              <div className={row === "best" ? "h-16 w-44 rounded bg-muted animate-pulse" : "h-11 w-36 rounded-md bg-muted animate-pulse"} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
