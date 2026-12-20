import { nearestTrainer } from "@mygamingassistant/api-client/wow/gathering/nearestTrainer";
import { cappedBody, cappedTitle } from "@mygamingassistant/api-client/wow/gathering/cappedText";
import { cappedRank } from "@mygamingassistant/api-client/wow/gathering/rankCaps";
import type { GatheringGuideBase } from "@mygamingassistant/api-client/wow/types/gathering/gatheringGuideBase";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { Banner } from "@platform/mobile";
import { View } from "react-native";
import { GATHERING_TEST_IDS } from "../../../constants/wowGathering";

interface GatheringRankBannerProps {
  guide: GatheringGuideBase;
  skill: number | null;
  faction: PlayerFaction;
  /** Your zone's name, to send you to a trainer there; null when not set. */
  zoneName: string | null;
}

/** "You're capped at 75": your skill won't rise until the next rank is trained. Nothing otherwise. */
export default function GatheringRankBanner({ guide, skill, faction, zoneName }: GatheringRankBannerProps) {
  const capped = cappedRank(guide.ranks, skill);
  if (!capped) return null;
  const trainer = nearestTrainer(guide.trainers, faction, zoneName);
  return (
    <View testID={GATHERING_TEST_IDS.capped}>
      <Banner message={`${cappedTitle(capped.current.cap)} ${cappedBody(capped.next.name, trainer.name, trainer.where)}`} tone="warning" />
    </View>
  );
}
