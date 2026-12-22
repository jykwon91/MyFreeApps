import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import { Banner } from "@platform/mobile";
import { MAP_MESSAGES } from "../../../constants/wowMap";
import type { MapLinkNote } from "../../../types/MapLinkNote";

interface MapLinkBannerProps {
  note: MapLinkNote;
  onRetry: () => void;
}

/** What became of a link's destination: still finding its NPC, the NPC list failed (with a retry), or not on the map. */
export default function MapLinkBanner({ note, onRetry }: MapLinkBannerProps) {
  if (note === "finding") return <Banner message={MAP_MESSAGES.findingNpc} tone="info" />;
  if (note === "failed") return <Banner actions={[{ label: MAP_MESSAGES.retry, onPress: onRetry }]} message={MAP_MESSAGES.npcLinkFailed} tone="error" />;
  return <Banner message={WORLD_MAP_COPY.linkMissing} tone="info" />;
}
