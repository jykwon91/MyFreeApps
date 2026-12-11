import type { GuildMilestoneDef } from "../../types/guild/guildMilestoneDef";
import { GUILD_TITLE_TIERS } from "./titleTiers";

/** Milestones are rare finds: every title one gives is legendary. */
export const GUILD_MILESTONE_TIER = GUILD_TITLE_TIERS.legendary;

/** A milestone is "new" on the Firsts showcase for this many days after we first saw it. */
export const GUILD_FIRST_NEW_DAYS = 7;

/**
 * Things every member will get to in the end, so the Arena doesn't rank them: the first member we see reach one keeps
 * its title for good (the backend records it, `wow_guild_milestone`). Keys match the backend's `GUILD_MILESTONE_KEYS`
 * (a backend test checks). Titles never reuse a real in-game title or rank.
 */
export const GUILD_MILESTONES: readonly GuildMilestoneDef[] = [
  { key: "all-dungeons", title: "Dungeon Delver", icon: "Mountain", earnedFor: "first to clear every dungeon", goal: "Every dungeon cleared",
    flavor: "Knows the Deadmines like the back of a gnome's hand." },
  { key: "max-alchemy", title: "Mad Alchemist", icon: "FlaskConical", earnedFor: "first to max Alchemy", goal: "Max Alchemy",
    flavor: "Brews first, reads the warning label later." },
  { key: "max-blacksmithing", title: "Forgemaster", icon: "Hammer", earnedFor: "first to max Blacksmithing", goal: "Max Blacksmithing",
    flavor: "Hammers out gear while everyone else queues for the anvil." },
  { key: "max-enchanting", title: "Runeweaver", icon: "Sparkles", earnedFor: "first to max Enchanting", goal: "Max Enchanting",
    flavor: "Turns your vendor trash into dust and your dust into dreams." },
  { key: "max-engineering", title: "Gadgeteer", icon: "Wrench", earnedFor: "first to max Engineering", goal: "Max Engineering",
    flavor: "Every invention works. Some of them even work as intended." },
  { key: "max-leatherworking", title: "Hidewright", icon: "Backpack", earnedFor: "first to max Leatherworking", goal: "Max Leatherworking",
    flavor: "Wears what they skinned. Fashion is a blood sport." },
  { key: "max-tailoring", title: "Threadmaster", icon: "Scissors", earnedFor: "first to max Tailoring", goal: "Max Tailoring",
    flavor: "Will make you a bag. Will not make it cheap." },
  { key: "max-herbalism", title: "Greenthumb", icon: "Leaf", earnedFor: "first to max Herbalism", goal: "Max Herbalism",
    flavor: "Peacebloom? Silverleaf? Bring a bigger bag." },
  { key: "max-mining", title: "Deepdelver", icon: "Pickaxe", earnedFor: "first to max Mining", goal: "Max Mining",
    flavor: "Dug too greedily and too deep, and loved every swing." },
  { key: "max-skinning", title: "Pelt Taker", icon: "PawPrint", earnedFor: "first to max Skinning", goal: "Max Skinning",
    flavor: "No boar leaves with its hide." },
  { key: "max-cooking", title: "Hearthcook", icon: "ChefHat", earnedFor: "first to max Cooking", goal: "Max Cooking",
    flavor: "Will cook for Westfall Stew." },
  { key: "max-firstaid", title: "Field Medic", icon: "HeartPulse", earnedFor: "first to max First Aid", goal: "Max First Aid",
    flavor: "Linen bandages are a whole philosophy." },
  { key: "max-fishing", title: "Lake Lurker", icon: "Fish", earnedFor: "first to max Fishing", goal: "Max Fishing",
    flavor: "Has strong opinions about bobbers." },
];
