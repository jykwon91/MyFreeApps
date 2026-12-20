import type { RankTrainer } from "../../data/professions/rankTrainerTypes";
import type { ProfessionRankStep } from "../../types/trainers/professionRankStep";
import type { PlayerFaction } from "../../types/worldMap";

/** The selected trainer's NPC id from the page's query, or null when it names none. */
export function parseTrainerParam(raw: string | null): number | null {
  if (raw === null) return null;
  const id = parseInt(raw, 10);
  return Number.isFinite(id) && id > 0 ? id : null;
}

/** The selected trainer's name: the profession's trainer list first, then each rank's trainers; "Trainer <id>" when neither knows them. */
export function selectedTrainerName(
  npcId: number,
  trainers: readonly RankTrainer[],
  steps: readonly ProfessionRankStep[],
  faction: PlayerFaction,
): string {
  const fromServices = trainers.find((trainer) => trainer.npcId === npcId)?.name;
  if (fromServices) return fromServices;
  for (const step of steps) {
    const rank = step.craftingRank?.trainers;
    const fromRank = rank?.kind === "list" ? rank.trainers[faction].find((trainer) => trainer.npcId === npcId)?.name : undefined;
    if (fromRank) return fromRank;
  }
  return `Trainer ${npcId}`;
}
