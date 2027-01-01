import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import type { TalentPlanPoint } from "@mygamingassistant/api-client/wow/types/builds/talentPlanPoint";

/** "Level 12: Demonic Embrace (3/5)". */
export default function TalentPointLine({ point }: { point: TalentPlanPoint }) {
  return (
    <li>
      <span className="tabular-nums text-muted-foreground">{BUILDS_COPY.talentPointLevel(point.level)}</span> {BUILDS_COPY.talentPoint(point.name, point.rank, point.maxRank)}
    </li>
  );
}
