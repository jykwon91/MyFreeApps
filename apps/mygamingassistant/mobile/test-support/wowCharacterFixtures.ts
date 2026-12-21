import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";

/** A level 37 warlock as `GET /wow/characters/test-character` answers, cut to what the phone's tests read. */
export function testCharacter(patch: Partial<CharacterResponse> = {}): CharacterResponse {
  return {
    slug: "test-character",
    name: "Test",
    surname: "Character",
    level: 37,
    race: "Gnome",
    class_id: 9,
    class_name: "Warlock",
    gender: "Female",
    faction: "alliance",
    guild: "topdeadcenter",
    guild_slug: "topdeadcenter",
    ruleset: "PvP",
    equipped_item_level: 28,
    last_login: "2026-12-04T16:43:05Z",
    has_render: true,
    items: [
      {
        slot: "HEAD", item_id: 3556, name: "Dread Mage Hat", quality: "uncommon", item_level: 30,
        inventory_type: "HEAD", inventory_type_name: "Head", subclass_name: "Cloth",
        binding: "Binds when equipped", armor: "35 Armor", weapon: null,
        stats: [{ text: "+7 Intellect", equip_bonus: false }, { text: "Equip: +3 spell damage.", equip_bonus: true }],
        enchantments: [], spells: [], set_name: null, requirements: ["Requires Level 25"],
        durability: "Durability 21 / 45", durability_low: true, description: null,
      },
      {
        slot: "MAIN_HAND", item_id: 1155, name: "Rod of the Sleepwalker", quality: "rare", item_level: 32,
        inventory_type: "TWOHWEAPON", inventory_type_name: "Two-Hand", subclass_name: "Staff",
        binding: "Binds when picked up", armor: null,
        weapon: { damage: "54 - 81 Damage", speed: "Speed 3.40", dps: "(19.9 damage per second)" },
        stats: [{ text: "+11 Intellect", equip_bonus: false }, { text: "+14 Shadow Damage", equip_bonus: true }],
        enchantments: [], spells: [], set_name: null, requirements: [], durability: "Durability 100 / 100", durability_low: false, description: null,
      },
    ],
    stats: {
      health: 1032, power: 1295, power_type: "Mana",
      strength: { base: 33, effective: 33 }, agility: { base: 38, effective: 41 },
      stamina: { base: 52, effective: 80 }, intellect: { base: 74, effective: 92 },
      spirit: { base: 77, effective: 99 },
      melee: { attack_power: 23, main_hand: { min: 54, max: 81, speed: 3.4, dps: 19.9 }, off_hand: null, crit: 4.93, hit: 0, haste: 0, expertise: 0 },
      ranged: { attack_power: 0, damage: null, crit: 5.1, hit: 0, haste: 0 },
      spell: { power: 11, healing: 12, crit: 6.37, hit: 0, haste: 0, penetration: 0, mana_regen: 16, mana_regen_casting: 0 },
      defenses: { armor: { base: 82, effective: 312 }, defense: { base: 185, effective: 185 }, dodge: 3.86, parry: 0, block: 0 },
      resistances: { arcane: 0, fire: 0, frost: 0, nature: 0, shadow: 10 },
      movement_speed: 100,
    },
    talents: null,
    professions: null,
    reputations: null,
    pvp: null,
    collections: { mounts: null, pets: null },
    dungeons: null,
    ...patch,
  };
}

/** What Blizzard sends for the sections after the stats: a tailor with a Destruction build, one faction in each kind of group, a few dungeons. */
export function testCharacterSections(): Partial<CharacterResponse> {
  return {
    professions: {
      primaries: [
        {
          id: 197, name: "Tailoring", skill: 100, max_skill: 150,
          recipes: [
            { id: 2359, name: "Bolt of Linen Cloth" },
            { id: 4306, name: "Blue Linen Robe" },
            { id: 2372, name: "Green Woolen Vest" },
            { id: 55451, name: "Filigreed Flame Leggings" },
            { id: 999999, name: "Mystery Stitching" },
          ],
        },
      ],
      secondaries: [
        { id: 185, name: "Cooking", skill: 40, max_skill: 75, recipes: [{ id: 2538, name: "Spiced Wolf Meat" }, { id: 2540, name: "Boiled Clams" }] },
        { id: 356, name: "Fishing", skill: 50, max_skill: 75, recipes: [{ id: 7620, name: "Fishing" }] },
      ],
    },
    reputations: [
      { id: 21, name: "Booty Bay", standing: "Hostile", tier: 1, value: 500, max: 3000 },
      { id: 47, name: "Ironforge", standing: "Exalted", tier: 7, value: 0, max: 0 },
      { id: 54, name: "Gnomeregan Exiles", standing: "Honored", tier: 5, value: 7888, max: 12000 },
      { id: 69, name: "Darnassus", standing: "Neutral", tier: 3, value: 100, max: 3000 },
      { id: 99999, name: "Brand New Faction", standing: "Friendly", tier: 4, value: 0, max: 6000 },
    ],
    talents: {
      groups: [{ active: true, picks: [{ id: 135420, rank: 5 }, { id: 135412, rank: 2 }, { id: 135456, rank: 1 }] }],
    },
    dungeons: {
      runs: 1234,
      dungeons: [
        { name: "Deadmines", wing: null, classic: true, boss: "Edwin VanCleef", kills: 3, level_min: 18, level_max: 23, required_level: null },
        { name: "Scarlet Monastery", wing: "Cathedral", classic: true, boss: "High Inquisitor Whitemane", kills: 0, level_min: 35, level_max: 45, required_level: null },
        { name: "Stratholme", wing: "Live", classic: true, boss: "Baron Rivendare", kills: null, level_min: 58, level_max: 60, required_level: 55 },
      ],
    },
    pvp: { rank: 0, honorable_kills: 21, deaths_from_players: 3, deaths_from_opposite_faction: null, top_honor_continent: "Eastern Kingdoms", top_honor_continent_kills: 17 },
    collections: {
      mounts: [{ id: 1, name: "Brown Horse", count: 1 }, { id: 2, name: "Gray Ram", count: 1 }],
      pets: Array.from({ length: 25 }, (_, index) => ({ id: 100 + index, name: `Pet ${String(index + 1).padStart(2, "0")}`, count: index === 0 ? 2 : 1 })),
    },
  };
}
