import type { NodeColorOffsets } from "../../../types/gathering/nodeColorOffsets";

/** Classic Era: a node is yellow 25 points above its required skill, green at +50, grey at +100. */
export const DEFAULT_NODE_OFFSETS: NodeColorOffsets = { yellow: 25, green: 50, grey: 100 };

/** A zone whose lowest mobs are more than this many levels above you is listed last, with a note. */
export const ZONE_LEVEL_SLACK = 2;

/** A zone with no Forever level range ranks as this many levels off yours (behind any zone that fits). */
export const UNKNOWN_LEVEL_GAP = 99;

/** Fewer Classic spawn points than this and a zone isn't worth the trip. */
export const MIN_ZONE_SPAWNS = 5;

/**
 * A zone ranks with the ones you can work only if at least this share of its spawn points of the
 * profession's nodes take no more than your skill; below it, it goes after those that do.
 */
export const MIN_PICKABLE_SHARE = 0.5;

/** How many ranked zones the guide shows. */
export const ZONES_SHOWN = 3;

/** With no skill typed, you've just trained it: skill 1. */
export const UNTRAINED_SKILL = 1;

/**
 * Classic Era's Skinning rule (unconfirmed for Forever): mobs up to this level
 * need only skill 1; up to `SKIN_SKILL_SPLIT` skill reaches skill ÷ 10 + 10,
 * past it skill ÷ 5.
 */
export const SKIN_ANY_SKILL_LEVEL = 10;
export const SKIN_SKILL_SPLIT = 100;

/** How many levels below the top of your band are still worth skinning. */
export const SKIN_BAND_WIDTH = 5;

/** Mobs more than this many levels above you aren't sent your way — too tough to farm. */
export const SKIN_LEVEL_HEADROOM = 2;

/** How many mobs a Skinning zone lists. */
export const MOBS_PER_ZONE = 3;

/** The skill box's line before you've typed a skill. */
export const GATHERING_SKILL_PROMPT = "Type your skill (open your profession window to see it) to see what's worth gathering and where.";

/** The page nav for a gathering guide, in the order the guide shows them. */
export const GATHERING_SECTIONS = [
  { id: "now", label: "Right now" },
  { id: "start", label: "Get started" },
  { id: "route", label: "Leveling route" },
  { id: "forever", label: "What's different in Forever" },
  { id: "reference", label: "Reference" },
] as const;

/** The Making gold page's "Gold from herbs" section (`#herbs`). */
export const GOLD_HERBS_SECTION_ID = "herbs";

/** How many herbs the gold ranking shows, and how many other zones each names. */
export const HERBS_SHOWN = 6;
export const HERB_OTHER_ZONES = 2;

/**
 * A herb is worth farming when one sells for at least this share of the best-priced herb you can pick,
 * and for at least `WORTH_FARMING_MIN_COPPER`. Half the top herb separates the herbs that carry a trip
 * (Dreamfoil, Sungrass) from the ones that sell cheap beside them (Purple Lotus); the floor stops the
 * best of a bad lot (Peacebloom at low skill) from being called worth it.
 */
export const WORTH_FARMING_MIN_SHARE = 0.5;
/** 10 silver, in copper. Low enough that a market crash doesn't write off every herb. */
export const WORTH_FARMING_MIN_COPPER = 1_000;
/** How many shared zones the "same trip" line names. */
export const SHARED_ZONES_SHOWN = 3;
