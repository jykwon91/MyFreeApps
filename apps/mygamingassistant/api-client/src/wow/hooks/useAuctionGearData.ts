import { useMemo } from "react";
import { findClass } from "../data/classes";
import { LOAD_STATUS } from "../data/loadStatus";
import { categoryFilterActive, describeActiveFilters, gearFilterActive } from "../lib/auctionHouse/auctionActiveFilters";
import { bisLevelFor } from "../lib/auctionHouse/bisLevel";
import { bisTarget } from "../lib/auctionHouse/bisTarget";
import { gearClassFor } from "../lib/auctionHouse/gearClass";
import { savedGearSpec } from "../lib/auctionHouse/savedGearSpec";
import type { AuctionFilters } from "../types/auctionHouse/auctionFilters";
import type { AuctionGearData } from "../types/auctionHouse/auctionGearData";
import { useAuctionBisPicks } from "./useAuctionBisPicks";
import { useCharacterSkills } from "./useCharacterSkills";
import { useClientItems } from "./useClientItems";
import { useItemCategories } from "./useItemCategories";
import { usePlayerSettings } from "./usePlayerSettings";

/**
 * Everything the gear, category and top-pick filters need, shared by the website and the phone: the three loads (each only once
 * something asks for it), the class and level they are for, and the filters that are on. `wantsGear` asks for the item list
 * without a gear filter (its group is open, or a character's upgrades need it).
 */
export function useAuctionGearData(filters: AuctionFilters, wantsGear: boolean): AuctionGearData {
  const [player] = usePlayerSettings();
  const gear = useClientItems(wantsGear || gearFilterActive(filters));
  const categories = useItemCategories(categoryFilterActive(filters));
  const bisLevel = bisLevelFor(filters, player.level);
  const gearClass = gearClassFor(filters, player.classId);
  const specId = useMemo(() => savedGearSpec(gearClass), [gearClass]);
  const skills = useCharacterSkills(gearClass);
  const bis = useAuctionBisPicks(filters.bis !== null, gearClass, specId, player.faction, bisLevel, skills);
  const classLabel = findClass(gearClass)?.name ?? gearClass;
  const categoriesIndex = categories.status === LOAD_STATUS.ready ? categories.index : null;
  const active = describeActiveFilters(filters, classLabel, categoriesIndex, bisTarget(bisLevel, gearClass, specId));
  const gearPending = gearFilterActive(filters) && gear.status !== LOAD_STATUS.ready;
  const categoryPending = categoryFilterActive(filters) && categories.status !== LOAD_STATUS.ready;
  const bisPending = filters.bis !== null && bis.status !== LOAD_STATUS.ready;
  return {
    gear,
    categories,
    bis,
    gearClass,
    classLabel,
    bisLevel,
    playerLevel: bisLevelFor({ bisLevel: null }, player.level),
    playerClass: player.classId,
    gearById: gear.status === LOAD_STATUS.ready ? gear.list.byId : null,
    categoriesIndex,
    bisPicks: bis.status === LOAD_STATUS.ready ? bis.picks : null,
    active,
    isPending: gearPending || categoryPending || bisPending,
  };
}
