import { findClass } from "@/games/wow-forever/data/classes";
import { MAX_LEVEL } from "@/games/wow-forever/data/levelCap";
import { PROFESSION_SKILL_LINES } from "@/games/wow-forever/data/professions/professionSkillLines";
import {
  EXTRA_PROFESSION_SKILL_LINES,
  GEAR_ITEM_CLASSES,
  GENERAL_ITEM_CLASSES,
  INVENTORY_TYPE_TABARD,
  ITEM_CLASS,
  REPUTATION_PROFESSIONS,
  REPUTATION_PROFESSION_LABEL,
  REWARD_REASON,
  REWARD_TAG_LABEL,
} from "@/games/wow-forever/data/reputation/reputationConfig";
import { canWear } from "@/games/wow-forever/gear/gearFilters";
import type { ClientItem } from "@/games/wow-forever/types/clientItem";
import type { CraftingProfession } from "@/games/wow-forever/types/crafting";
import type { ItemScorer } from "@/games/wow-forever/types/itemCompare/itemScorer";
import type { ReputationReward } from "@/games/wow-forever/types/reputation/reputationReward";
import type { RewardFit } from "@/games/wow-forever/types/reputation/rewardFit";
import { REWARD_TAG } from "@/games/wow-forever/types/reputation/rewardTag";
import type { RewardViewer } from "@/games/wow-forever/types/reputation/rewardViewer";

/** The profession a skill line belongs to; null for one no picker option covers. */
export function professionOfSkillLine(skillLine: number): CraftingProfession | null {
  const own = REPUTATION_PROFESSIONS.find((p) => PROFESSION_SKILL_LINES[p] === skillLine);
  return own ?? EXTRA_PROFESSION_SKILL_LINES[skillLine] ?? null;
}

const OTHER = (reason: string): RewardFit => ({ tag: REWARD_TAG.other, label: REWARD_TAG_LABEL.other, reason });
const GENERAL: RewardFit = { tag: REWARD_TAG.general, label: REWARD_TAG_LABEL.general, reason: REWARD_REASON.general };

/**
 * Who a reward is good for. A profession's recipe or item goes to that profession; gear goes to
 * the class when it can wear it and it scores above 0 with the class's weights; bags, consumables,
 * reagents, quest and misc items and tabards go to anyone; the rest isn't for this viewer (gear missing
 * from the item list says its stats aren't known).
 */
export function rewardFit(reward: ReputationReward, viewer: RewardViewer, item: ClientItem | undefined, score: ItemScorer): RewardFit {
  const className = findClass(viewer.classId)?.name ?? viewer.classId;
  if (reward.skillLine !== null) {
    const profession = professionOfSkillLine(reward.skillLine);
    if (profession === null || !viewer.professions.includes(profession)) return OTHER(REWARD_REASON.otherProfession);
    const reason = reward.itemClass === ITEM_CLASS.recipe ? REWARD_REASON.profession : REWARD_REASON.professionItem;
    return { tag: REWARD_TAG.profession, label: REPUTATION_PROFESSION_LABEL[profession], reason };
  }
  if (reward.classes !== null && !reward.classes.includes(viewer.classId)) return OTHER(REWARD_REASON.otherClass);
  if (item) {
    if (canWear(item, viewer.classId, MAX_LEVEL) && score(item) > 0) {
      return { tag: REWARD_TAG.class, label: className, reason: REWARD_REASON.classGear };
    }
    return OTHER(REWARD_REASON.noStats);
  }
  if (GENERAL_ITEM_CLASSES.has(reward.itemClass) || reward.itemClass === ITEM_CLASS.recipe || reward.inventoryType === INVENTORY_TYPE_TABARD) {
    return GENERAL;
  }
  if (reward.classes !== null) return { tag: REWARD_TAG.class, label: className, reason: REWARD_REASON.classOnly };
  return OTHER(GEAR_ITEM_CLASSES.has(reward.itemClass) ? REWARD_REASON.statsUnknown : REWARD_REASON.noStats);
}
