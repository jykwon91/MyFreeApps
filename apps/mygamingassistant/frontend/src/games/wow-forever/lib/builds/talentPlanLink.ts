import type { WowClassId } from "@/games/wow-forever/data/classes";
import {
  MAX_TALENT_LEVEL,
  TALENT_BUILD_PARAM,
  TALENT_LEVEL_PARAM,
  TALENT_ORDER_PARAM,
  TALENTS_PATH,
} from "@/games/wow-forever/data/talents/talentConfig";
import { encodeTalentBuild } from "@/games/wow-forever/lib/talents/talentBuildCode";
import { encodeTalentOrder } from "@/games/wow-forever/lib/talents/talentOrderCode";
import type { TalentPlan } from "@/games/wow-forever/types/builds/talentPlan";

/** The talent calculator opened on a suggested build, with its spend order. */
export function talentPlanLink(classId: WowClassId, plan: TalentPlan): string {
  const params = new URLSearchParams({
    [TALENT_BUILD_PARAM]: encodeTalentBuild(plan.build),
    [TALENT_LEVEL_PARAM]: String(MAX_TALENT_LEVEL),
    [TALENT_ORDER_PARAM]: encodeTalentOrder(plan.order),
  });
  return `${TALENTS_PATH}/${classId}?${params.toString()}`;
}
