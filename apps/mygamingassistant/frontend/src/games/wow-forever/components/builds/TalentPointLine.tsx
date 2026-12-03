import type { TalentPlanPoint } from "@/games/wow-forever/types/builds/talentPlanPoint";

/** "Level 12: Demonic Embrace (3/5)". */
export default function TalentPointLine({ point }: { point: TalentPlanPoint }) {
  return (
    <li>
      <span className="tabular-nums text-muted-foreground">Level {point.level}:</span> {point.name} ({point.rank}/{point.maxRank})
    </li>
  );
}
