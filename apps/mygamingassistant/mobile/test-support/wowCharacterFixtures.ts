import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";

/** A level 37 warlock as `GET /wow/characters/jason-kwon` answers, cut to what the phone's tests read. */
export function jasonKwon(patch: Partial<CharacterResponse> = {}): CharacterResponse {
  return {
    slug: "jason-kwon",
    name: "Jason",
    surname: "Kwon",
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
        stats: [{ text: "+11 Intellect", equip_bonus: false }],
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
