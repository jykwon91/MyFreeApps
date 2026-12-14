/** Three placeholder Help each other cards, for while the list or the prices it depends on load. */
export default function GuildMatchCardsSkeleton() {
  return (
    <div className="space-y-3" data-testid="help-cards-skeleton">
      {[1, 2, 3].map((n) => (
        <div key={n} className="rounded-lg border bg-card p-3 space-y-2">
          <div className="flex gap-2 items-center">
            <div className="h-5 w-24 rounded bg-muted animate-pulse" />
            <div className="text-muted-foreground">→</div>
            <div className="h-5 w-24 rounded bg-muted animate-pulse" />
          </div>
          <div className="h-4 w-48 rounded bg-muted animate-pulse" />
          <div className="flex gap-1.5">
            {[1, 2, 3].map((r) => (
              <div key={r} className="h-5 w-16 rounded bg-muted animate-pulse" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
