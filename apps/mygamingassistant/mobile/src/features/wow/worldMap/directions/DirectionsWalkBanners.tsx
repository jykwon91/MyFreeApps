import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { WALK_STATUS, type WalkStatus } from "@mygamingassistant/api-client/wow/hooks/useWalkGraphs";
import { Banner } from "@platform/mobile";

interface DirectionsWalkBannersProps {
  walkStatus: WalkStatus;
  onRetryWalk: () => void;
}

/** What to say when the walking routes didn't load (with Retry) or are of a layout this app can't read: shown with a route or with none. */
export default function DirectionsWalkBanners({ walkStatus, onRetryWalk }: DirectionsWalkBannersProps) {
  if (walkStatus === WALK_STATUS.outdated) return <Banner message={DIRECTIONS_COPY.walkAppOutdated} tone="warning" />;
  if (walkStatus === WALK_STATUS.error) return <Banner actions={[{ label: DIRECTIONS_COPY.retry, onPress: onRetryWalk }]} message={DIRECTIONS_COPY.walkLoadFailed} tone="warning" />;
  return null;
}
