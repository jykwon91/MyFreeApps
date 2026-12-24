import { LoadingButton } from "@platform/ui";
import RaidPageMeta from "@/games/wow-forever/components/raid/RaidPageMeta";
import { RAID_MAIN_CLASS } from "@mygamingassistant/api-client/wow/data/raidPage";
import { RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";

interface RaidLoadErrorProps {
  message: string;
  isRetrying: boolean;
  onRetry: () => void;
}

/** The raid couldn't be read — too many requests, the server, the network: what happened, and [Retry]. */
export default function RaidLoadError({ message, isRetrying, onRetry }: RaidLoadErrorProps) {
  return (
    <div className={RAID_MAIN_CLASS}>
      <RaidPageMeta title="Raid" />
      <section aria-labelledby="raid-load-error" className="space-y-3 rounded-xl border bg-card p-6">
        <h1 id="raid-load-error" className="text-xl font-semibold">
          {RAID_PAGE_COPY.loadErrorTitle}
        </h1>
        <p role="alert" className="text-sm text-muted-foreground">
          {message}
        </p>
        <LoadingButton variant="secondary" isLoading={isRetrying} loadingText={RAID_PAGE_COPY.retrying} onClick={onRetry}>
          {RAID_PAGE_COPY.retry}
        </LoadingButton>
      </section>
    </div>
  );
}
