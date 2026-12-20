import { RANK_ERRAND_COPY } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import type { CraftingRank } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingTrainers";
import type { RankTrainer as RankTrainerNpc } from "@mygamingassistant/api-client/wow/data/professions/rankTrainerTypes";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { Banner } from "@platform/mobile";
import RankErrand from "./RankErrand";
import RankTrainerList from "./RankTrainerList";

interface RankTrainerProps {
  rank: CraftingRank;
  faction: PlayerFaction;
  professionLabel: string;
  zoneId: number | null;
  /** The listed trainers to show when only some of the rank's teach this (a recipe): every listed trainer when left out. */
  trainers?: readonly RankTrainerNpc[];
}

/** Who gives a rank to your faction: every trainer, the one NPC with the book or the quest, or the dungeon its trainer is inside. */
export default function RankTrainer({ rank, faction, professionLabel, zoneId, trainers }: RankTrainerProps) {
  const t = rank.trainers;
  if (t.kind === "list") {
    return <RankTrainerList label={`${rank.name} ${professionLabel}`} trainers={trainers ?? t.trainers[faction]} zoneId={zoneId} />;
  }
  if (t.kind === "book") {
    return <RankErrand book={{ verb: RANK_ERRAND_COPY.buy, itemId: t.bookItemId, name: t.book }} npc={t.vendors[faction]} text={RANK_ERRAND_COPY.buyFrom(t.price)} trip={t.trip[faction]} />;
  }
  if (t.kind === "quest") {
    return <RankErrand detail={t.detail[faction]} npc={t.givers[faction]} text={RANK_ERRAND_COPY.quest(t.quest)} trip={t.trip[faction]} />;
  }
  return <Banner message={RANK_ERRAND_COPY.dungeon(t.name, t.dungeon, t.detail)} tone="warning" />;
}
