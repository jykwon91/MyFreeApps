import type { WowClassId } from "../classes";
import type { RaidDuty } from "../../types/raidPrep/raidDuty";

const duty = (key: string, text: string, ...spells: string[]): RaidDuty => ({ key, text, spells });

/** What each class is usually asked to do in a raid (Classic practice; the spells are Forever's). */
export const RAID_DUTIES: Readonly<Record<WowClassId, readonly RaidDuty[]>> = {
  warlock: [
    duty("shards", "Farm Soul Shards before the raid: Healthstones, Soulstones and summons all use them.", "Drain Soul"),
    duty("summon", "Get to the entrance early and summon the others (two people have to click the portal).", "Ritual of Summoning"),
    duty("healthstone", "Make Healthstones for the raid, tanks and healers first.", "Create Healthstone"),
    duty("soulstone", "Keep a Soulstone on a healer who can resurrect, so a wipe doesn't mean a corpse run.", "Create Soulstone"),
    duty("curses", "Agree with the other warlocks who keeps which curse up.", "Curse of the Elements", "Curse of Recklessness"),
    duty("banish", "Banish or control demons and elementals when the raid leader asks.", "Banish"),
  ],
  mage: [
    duty("intellect", "Buff Intellect on everyone who uses mana (bring the reagent).", "Arcane Brilliance"),
    duty("food", "Conjure water and food for the raid.", "Conjure Water", "Conjure Food"),
    duty("decurse", "Remove curses.", "Remove Lesser Curse"),
    duty("control", "Sheep and interrupt what you're assigned.", "Polymorph", "Counterspell"),
  ],
  priest: [
    duty("fortitude", "Buff Stamina on the raid (bring the reagent).", "Prayer of Fortitude"),
    duty("dispel", "Dispel magic and disease in your group.", "Dispel Magic", "Abolish Disease"),
    duty("fear", "Cover the tanks against fear.", "Fear Ward"),
  ],
  druid: [
    duty("mark", "Buff the raid (bring the reagent).", "Gift of the Wild"),
    duty("rebirth", "Keep the combat resurrection for a tank or healer.", "Rebirth"),
    duty("curse", "Remove curses and poisons.", "Remove Curse", "Abolish Poison"),
    duty("innervate", "Give your mana cooldown to the healer who needs it.", "Innervate"),
  ],
  paladin: [
    duty("blessings", "Agree who gives which Blessing, and bring the reagent.", "Greater Blessing of Kings", "Greater Blessing of Might"),
    duty("cleanse", "Cleanse your group.", "Cleanse"),
    duty("aura", "Run the aura the raid leader asks for.", "Devotion Aura"),
  ],
  shaman: [
    duty("totems", "Drop the totems your group needs, for that fight.", "Windfury Totem", "Mana Spring Totem", "Tremor Totem"),
    duty("purge", "Purge enemy buffs.", "Purge"),
    duty("reincarnation", "Bring the reagent for your self-resurrection.", "Reincarnation"),
  ],
  hunter: [
    duty("ammo", "Bring a full quiver or pouch, plus spare ammunition and pet food."),
    duty("tranq", "Get and assign the frenzy dispel if a boss needs it.", "Tranquilizing Shot"),
    duty("mark", "Keep your mark on the boss.", "Hunter's Mark"),
  ],
  warrior: [
    duty("shout", "Keep your shout up on your group.", "Battle Shout"),
    duty("sunder", "Tanks and assigned players stack armor reduction.", "Sunder Armor"),
    duty("interrupt", "Interrupt and taunt as assigned.", "Pummel", "Taunt"),
  ],
  rogue: [
    duty("poisons", "Bring enough poisons for the whole raid night."),
    duty("kick", "Interrupt as assigned.", "Kick"),
  ],
};
