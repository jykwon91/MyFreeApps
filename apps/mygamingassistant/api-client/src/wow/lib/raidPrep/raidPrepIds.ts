import type { WowClassId } from "../../data/classes";
import type { RaidPrepAttunementStep } from "../../types/raidPrep/raidPrepAttunementStep";
import type { RaidPrepKey } from "../../types/raidPrep/raidPrepKey";

/** Ids of the ticks in the Raid preparation list. Item and enchant ticks live in the Pre-raid BiS list instead. */
export const stepTickId = (step: RaidPrepAttunementStep): string => `q:${step.questId ?? step.title}`;
export const dutyTickId = (raid: RaidPrepKey, classId: WowClassId, key: string): string => `${raid}:duty:${classId}:${key}`;
export const supplyTickId = (raid: RaidPrepKey, itemId: number): string => `${raid}:supply:${itemId}`;
/** "Not packed" for one supply, for the bags file written at `savedAt`: a newer file is judged afresh. */
export const supplyUnpackedId = (raid: RaidPrepKey, itemId: number, savedAt: number): string => `${raid}:unpacked:${itemId}:${savedAt}`;
/** Every "not packed" id of one supply, whichever bags file it was for. */
export const supplyUnpackedPrefix = (raid: RaidPrepKey, itemId: number): string => `${raid}:unpacked:${itemId}:`;
