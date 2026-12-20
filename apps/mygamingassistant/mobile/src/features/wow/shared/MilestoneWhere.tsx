import type { MilestoneStep } from "@mygamingassistant/api-client/wow/data/professions/professionTypes";
import { listedRankTrainers } from "@mygamingassistant/api-client/wow/data/professions/rankTrainers";
import { milestoneNpc } from "@mygamingassistant/api-client/wow/lib/milestoneNpc";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { View } from "react-native";
import RankTrainerList from "./RankTrainerList";
import TrainerLine from "./TrainerLine";

interface MilestoneWhereProps {
  step: MilestoneStep;
  faction: PlayerFaction;
  zoneId: number | null;
}

/** Where a route milestone happens: every trainer who teaches the rank, and/or the NPC with the book or quest. */
export default function MilestoneWhere({ step, faction, zoneId }: MilestoneWhereProps) {
  const npc = milestoneNpc(step, faction);
  if (!step.teaches && !npc) return null;
  return (
    <View>
      {step.teaches ? <RankTrainerList label={`${step.teaches.rank} ${step.teaches.profession}`} trainers={listedRankTrainers(step.teaches.profession, step.teaches.rank)[faction]} zoneId={zoneId} /> : null}
      {npc ? <TrainerLine npc={npc} /> : null}
    </View>
  );
}
