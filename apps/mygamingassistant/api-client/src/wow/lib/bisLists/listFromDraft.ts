import { MAX_LEVEL } from "../../data/levelCap";
import { BIS_LIST_START } from "../../data/bisLists/bisListStartOptions";
import { cleanBisListName } from "./bisListName";
import { suggestedBisListName } from "./bisListText";
import { recommendedBisItems } from "./recommendedBisItems";
import type { BisListDraft } from "../../types/bisLists/bisListDraft";
import type { SharedBisList } from "../../types/bisLists/sharedBisList";
import type { ClientItem } from "../../types/clientItem";
import type { GearData } from "../../types/gearData";
import type { PlayerFaction } from "../../types/worldMap";

/** The new list a filled-in form makes: empty, or the recommended picks for it (quest rewards from `faction`'s side). */
export function listFromDraft(draft: BisListDraft, faction: PlayerFaction, items: readonly ClientItem[], gear: GearData): SharedBisList {
  const { classId, specId, phase } = draft;
  const name = cleanBisListName(draft.name, suggestedBisListName(draft));
  if (draft.start === BIS_LIST_START.blank) return { name, classId, specId, phase, items: {} };
  const level = Math.min(Math.max(1, Math.round(draft.level ?? MAX_LEVEL)), MAX_LEVEL);
  return {
    name,
    classId,
    specId,
    phase,
    items: recommendedBisItems(items, gear, { classId, specId, phase, level, faction }),
  };
}
