import type { CraftReagent } from "../crafting";

/** A craft with a cooldown of an hour or more, from the Forever client (`scripts/wow_professions/cooldowns.py`). */
export interface CooldownCraft {
  spell: number;
  /** A crafting profession id ("tailoring"). */
  profession: string;
  name: string;
  skill: number;
  cooldownMs: number;
  /** The item you use to do it (Salt Shaker), or null for a recipe you learn. */
  item: { id: number; name: string } | null;
  reagents: CraftReagent[];
  creates: { id: number; name: string; count: number };
  /** Crafts with the same number share one cooldown. */
  shared: number | null;
  /** What you must stand beside ("Moonwell"). */
  focus: string | null;
}
