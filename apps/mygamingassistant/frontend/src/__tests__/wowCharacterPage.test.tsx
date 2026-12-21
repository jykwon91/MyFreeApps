/**
 * WoW Forever "Your character" — lookup by name, remembered names, the gear
 * sheet with rolled stats, empty and two-hand sockets, errors, setting MGA's
 * pages to the character, and the stats panel (class default tab, gear bonus,
 * remembered tab, hands without weapons), and the talents panel (point split,
 * rank text, the calculator link, failures and unknown talents), and the
 * reputation pane (game headers, own side first, Other, caps, guard warnings).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { RECENT_CHARACTERS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { CHARACTER_STATS_TAB_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/character/characterStatsConfig";
import { CALCULATOR_ILLEGAL_REASON, CALCULATOR_UNKNOWN_REASON } from "@mygamingassistant/api-client/wow/data/character/characterTalentsConfig";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import {
  groupKnownRecipes,
  guideProfession,
  professionGuideHref,
  recipeColorAt,
} from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import { recipeSpell } from "@mygamingassistant/api-client/wow/lib/character/recipeSpell";
import { fitsNow } from "@mygamingassistant/api-client/wow/lib/character/characterDungeons";
import { collectionsSummary } from "@mygamingassistant/api-client/wow/lib/character/characterCollections";
import { pvpRankLabel, pvpSummary } from "@mygamingassistant/api-client/wow/lib/character/characterPvp";
import { groupReputations, standingPercent } from "@mygamingassistant/api-client/wow/lib/character/characterReputation";
import { pickedTalent } from "@mygamingassistant/api-client/wow/lib/character/characterTalents";
import { characterNameFromSlug, characterSlugFromName } from "@mygamingassistant/api-client/wow/lib/character/characterSlug";
import { withRecentCharacter } from "@mygamingassistant/api-client/wow/lib/character/recentCharacters";
import WowCharacterPage from "@/games/wow-forever/pages/WowCharacterPage";
import type { CharacterItem } from "@mygamingassistant/api-client/wow/types/character/characterItem";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import type { CharacterStats } from "@mygamingassistant/api-client/wow/types/character/characterStats";

const mockQuery = vi.fn();
vi.mock("@mygamingassistant/api-client/wow/api/wowCharacterApi", () => ({
  useGetCharacterQuery: (slug: string, opts: { skip: boolean }) => mockQuery(slug, opts),
}));

function item(overrides: Partial<CharacterItem>): CharacterItem {
  return {
    slot: "HEAD",
    item_id: 3556,
    name: "Dread Mage Hat",
    quality: "uncommon",
    item_level: 30,
    inventory_type: "HEAD",
    inventory_type_name: "Head",
    subclass_name: "Cloth",
    binding: "Binds when picked up",
    armor: "35 Armor",
    weapon: null,
    stats: [
      { text: "+7 Intellect", equip_bonus: false },
      { text: "+7 Spirit", equip_bonus: true },
    ],
    enchantments: [],
    spells: [],
    set_name: null,
    requirements: ["Classes: Warlock"],
    durability: "Durability 21 / 45",
    durability_low: true,
    description: null,
    ...overrides,
  };
}

const STATS: CharacterStats = {
  health: 1032,
  power: 1295,
  power_type: "Mana",
  strength: { base: 33, effective: 33 },
  agility: { base: 38, effective: 41 },
  stamina: { base: 52, effective: 80 },
  intellect: { base: 74, effective: 92 },
  spirit: { base: 77, effective: 99 },
  melee: {
    attack_power: 23,
    main_hand: { min: 54, max: 81, speed: 3.4, dps: 19.9 },
    off_hand: null,
    crit: 4.93,
    hit: 0,
    haste: 0,
    expertise: 0,
  },
  ranged: { attack_power: 0, damage: { min: 21, max: 39, speed: null, dps: null }, crit: 5.1, hit: 0, haste: 0 },
  spell: { power: 11, healing: 11, crit: 6.37, hit: 0, haste: 0, penetration: 0, mana_regen: 16, mana_regen_casting: 0 },
  defenses: {
    armor: { base: 82, effective: 312 },
    defense: { base: 185, effective: 185 },
    dodge: 3.86,
    parry: 0,
    block: 0,
  },
  resistances: { arcane: 0, fire: 0, frost: 0, nature: 0, shadow: 10 },
  movement_speed: 100,
};

/** A real level 37 Affliction warlock's 28 points (Blizzard's ids, as in the tree files). */
const PICKS = [
  { id: 135456, rank: 2 },
  { id: 135455, rank: 5 },
  { id: 135451, rank: 3 },
  { id: 135450, rank: 2 },
  { id: 135448, rank: 3 },
  { id: 142628, rank: 5 },
  { id: 135445, rank: 1 },
  { id: 135443, rank: 1 },
  { id: 135442, rank: 3 },
  { id: 135441, rank: 3 },
];

const CHARACTER: CharacterResponse = {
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
  last_login: new Date(Date.now() - 2 * 3_600_000).toISOString(),
  has_render: true,
  items: [
    item({}),
    item({
      slot: "MAIN_HAND",
      item_id: 1155,
      name: "Rod of the Sleepwalker",
      quality: "rare",
      inventory_type: "TWOHWEAPON",
      inventory_type_name: "Two-Hand",
      subclass_name: "Staff",
      armor: null,
      weapon: { damage: "54 - 81 Damage", speed: "Speed 3.40", dps: "(19.9 damage per second)" },
      stats: [],
      spells: ["Equip: Increases damage and healing done by magical spells and effects by up to 11."],
      durability: "Durability 60 / 65",
      durability_low: false,
      description: "It hums.",
    }),
  ],
  stats: STATS,
  talents: { groups: [{ active: true, picks: PICKS }] },
  professions: {
    primaries: [
      {
        id: 197,
        name: "Tailoring",
        skill: 60,
        max_skill: 150,
        recipes: [
          { id: 2359, name: "Bolt of Linen Cloth" },
          { id: 2408, name: "Brown Linen Pants" },
          { id: 2361, name: "Brown Linen Vest" },
          { id: 2380, name: "Handstitched Linen Britches" },
          { id: 999999, name: "Mystery Weave" },
        ],
      },
      {
        id: 333,
        name: "Enchanting",
        skill: 30,
        max_skill: 75,
        recipes: [
          { id: 7316, name: "Disenchant" },
          { id: 4289, name: "Enchant Bracer - Minor Health" },
        ],
      },
    ],
    secondaries: [
      {
        id: 185,
        name: "Cooking",
        skill: 187,
        max_skill: 225,
        recipes: [
          { id: 3964, name: "Boiled Clams" },
          { id: 2795, name: "Beer Basted Boar Ribs" },
        ],
      },
      { id: 356, name: "Fishing", skill: 1, max_skill: 75, recipes: [{ id: 7620, name: "Fishing" }] },
    ],
  },
  reputations: [
    { id: 72, name: "Stormwind", standing: "Exalted", tier: 7, value: 0, max: 0 },
    { id: 47, name: "Ironforge", standing: "Honored", tier: 5, value: 7888, max: 12000 },
    { id: 21, name: "Booty Bay", standing: "Hostile", tier: 1, value: 1200, max: 3000 },
    { id: 369, name: "Gadgetzan", standing: "Friendly", tier: 4, value: 500, max: 6000 },
    { id: 470, name: "Ratchet", standing: "Unfriendly", tier: 2, value: 900, max: 3000 },
    { id: 68, name: "Undercity", standing: "Hated", tier: 0, value: 0, max: 36000 },
    { id: 2740, name: "Kirin Tor", standing: "Neutral", tier: 3, value: 250, max: 3000 },
    { id: 469, name: "Alliance", standing: "Revered", tier: 6, value: 0, max: 21000 },
  ],
  pvp: {
    rank: 0,
    honorable_kills: 21,
    deaths_from_players: 31,
    deaths_from_opposite_faction: 30,
    top_honor_continent: "Eastern Kingdoms",
    top_honor_continent_kills: 17,
  },
  collections: {
    mounts: [
      { id: 3111, name: "Cerulean Prideclaw", count: 1 },
      { id: 3130, name: "Veteran Adventurer's Loyal Companion", count: 1 },
    ],
    pets: [
      { id: 5161, name: "Mini Diablo", count: 1 },
      { id: 5138, name: "Pachimari", count: 2 },
    ],
  },
  dungeons: {
    runs: 20,
    dungeons: [
      { name: "Hall of Thanes", wing: null, classic: false, boss: "Durgen Dirgehammer", kills: 1, level_min: 13, level_max: 20, required_level: null },
      { name: "Deadmines", wing: null, classic: true, boss: "Edwin VanCleef", kills: 2, level_min: 16, level_max: 16, required_level: 10 },
      { name: "Scarlet Monastery", wing: "Graveyard", classic: true, boss: "Bloodmage Thalnos", kills: null, level_min: 30, level_max: 30, required_level: 20 },
      { name: "Uldaman", wing: null, classic: true, boss: "Archaedas", kills: 0, level_min: 35, level_max: 35, required_level: 30 },
      { name: "The Drowned City", wing: null, classic: false, boss: null, kills: null, level_min: 35, level_max: 42, required_level: null },
      { name: "Blackrock Depths", wing: null, classic: true, boss: "Emperor Dagran Thaurissan", kills: 0, level_min: 48, level_max: 48, required_level: 40 },
    ],
  },
};

function query(extra: Record<string, unknown>) {
  return { data: undefined, error: undefined, isFetching: false, ...extra };
}

function LocationProbe() {
  return <span data-testid="location">{useLocation().pathname}</span>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/wow-forever/character" element={<WowCharacterPage />} />
        <Route path="/wow-forever/character/:slug" element={<WowCharacterPage />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  mockQuery.mockReturnValue(query({}));
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("character names", () => {
  it("turns a typed name into Blizzard's first-surname address", () => {
    expect(characterSlugFromName("  Test Character ")).toBe("test-character");
    expect(characterSlugFromName("Zoë Ashford")).toBe("zoë-ashford");
    expect(characterSlugFromName("test-character")).toBe("test-character");
    expect(characterSlugFromName("Test")).toBeNull();
    expect(characterSlugFromName("Test Character Smith")).toBeNull();
    expect(characterSlugFromName("T3st Character")).toBeNull();
    expect(characterNameFromSlug("test-character")).toBe("Test Character");
  });

  it("keeps the newest name first, without repeats, up to five", () => {
    expect(withRecentCharacter(["a-b", "c-d"], "c-d")).toEqual(["c-d", "a-b"]);
    expect(withRecentCharacter(["aa-a", "bb-b", "cc-c", "dd-d", "ee-e"], "ff-f")).toHaveLength(5);
  });
});

describe("WowCharacterPage", () => {
  it("looks up a typed name and opens its page", () => {
    renderAt("/wow-forever/character");
    expect(mockQuery).toHaveBeenCalledWith("", { skip: true });
    fireEvent.change(screen.getByLabelText(/character name/i), { target: { value: "Test Character" } });
    fireEvent.click(screen.getByRole("button", { name: "Look up" }));
    expect(screen.getByTestId("location")).toHaveTextContent("/wow-forever/character/test-character");
    expect(mockQuery).toHaveBeenLastCalledWith("test-character", { skip: false });
  });

  it("asks for both names when only one is typed, and looks nothing up", () => {
    renderAt("/wow-forever/character");
    fireEvent.change(screen.getByLabelText(/character name/i), { target: { value: "Test" } });
    fireEvent.click(screen.getByRole("button", { name: "Look up" }));
    expect(screen.getByText(/first name and surname, like/i)).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/wow-forever\/character$/);
  });

  it("shows the sheet: who they are, the picture and each item's rolled stats", () => {
    mockQuery.mockReturnValue(query({ data: CHARACTER }));
    renderAt("/wow-forever/character/test-character");
    expect(screen.getByRole("heading", { name: "Test Character" })).toBeInTheDocument();
    expect(screen.getByText(/Level 37 Gnome Warlock/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Guild topdeadcenter: see its members/ })).toHaveAttribute(
      "href",
      "/wow-forever/topdeadcenter?me=test-character",
    );
    expect(screen.getByText(/From their last log out, 2 hours ago/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Test Character in their current gear/ })).toHaveAttribute(
      "src",
      "/api/wow/characters/test-character/render.png",
    );
    const hat = screen.getByRole("heading", { name: "Dread Mage Hat" }).closest("li") as HTMLElement;
    expect(within(hat).getByText("+7 Spirit").closest("p")).toHaveClass("text-green-700");
    expect(within(hat).getByText("Repair soon")).toBeInTheDocument();
  });

  it("stacks every item's stats without a click and keeps the rest of its tooltip in a dropdown", () => {
    mockQuery.mockReturnValue(query({ data: CHARACTER }));
    renderAt("/wow-forever/character/test-character");
    const card = screen.getByRole("heading", { name: "Rod of the Sleepwalker" }).closest("li") as HTMLElement;
    const stats = within(card).getByTestId("character-item-stats");
    expect([...stats.querySelectorAll("p")].map((line) => line.textContent)).toEqual(
      expect.arrayContaining(["54 - 81 DamageSpeed 3.40", "Equip: Increases damage and healing done by magical spells and effects by up to 11."]),
    );
    expect(screen.queryAllByTestId("character-item-details")).toHaveLength(0);
    const more = within(card).getByRole("button", { name: "More about Rod of the Sleepwalker" });
    fireEvent.click(more);
    expect(more).toHaveAttribute("aria-expanded", "true");
    const details = within(card).getByTestId("character-item-details");
    expect(within(details).getByText(/It hums/)).toBeInTheDocument();
    expect(within(details).queryByText(/Speed 3.40/)).not.toBeInTheDocument();
    fireEvent.click(more);
    expect(details).not.toBeInTheDocument();
  });

  it("says no item level for an item Blizzard gives none, on the card or in its dropdown", () => {
    mockQuery.mockReturnValue(query({ data: { ...CHARACTER, items: CHARACTER.items.map((each) => ({ ...each, item_level: 0 })) } }));
    renderAt("/wow-forever/character/test-character");
    for (const more of screen.getAllByRole("button", { name: /^More about/ })) fireEvent.click(more);
    const gear = screen.getByRole("region", { name: "Equipped gear" });
    expect(gear).not.toHaveTextContent(/ilvl|item level/i);
  });

  it("draws empty sockets, the off hand a two-hander fills, and no empty ammo slot", () => {
    mockQuery.mockReturnValue(query({ data: CHARACTER }));
    renderAt("/wow-forever/character/test-character");
    expect(screen.getByText("Two-hand weapon equipped")).toBeInTheDocument();
    const left = screen.getByRole("list", { name: "Left side" });
    expect(within(left).getAllByText("Empty")).toHaveLength(7); // every left slot but Head
    expect(screen.queryByText(/Ammo:/)).not.toBeInTheDocument();
  });

  it("remembers a name once Blizzard knows it, and reopens it next visit", () => {
    mockQuery.mockReturnValue(query({ data: CHARACTER }));
    const { unmount } = renderAt("/wow-forever/character/test-character");
    expect(JSON.parse(window.localStorage.getItem(RECENT_CHARACTERS_STORAGE_KEY) ?? "[]")).toEqual(["test-character"]);
    unmount();
    renderAt("/wow-forever/character");
    expect(screen.getByTestId("location")).toHaveTextContent("/wow-forever/character/test-character");
    expect(screen.getByRole("button", { name: "Test Character" })).toHaveAttribute("aria-pressed", "true");
  });

  it("links only topdeadcenter: another guild's badge is plain text", () => {
    mockQuery.mockReturnValue(query({ data: { ...CHARACTER, guild: "Other Guild", guild_slug: "other-guild" } }));
    renderAt("/wow-forever/character/test-character");
    expect(screen.getByText("<Other Guild>")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Guild Other Guild/ })).not.toBeInTheDocument();
  });

  it("never remembers a name Blizzard doesn't know, and says how to fix it", () => {
    mockQuery.mockReturnValue(query({ error: { status: 404, data: { detail: "character_not_found" } } }));
    renderAt("/wow-forever/character/nobody-here");
    expect(screen.getByRole("alert")).toHaveTextContent(/no character by that name/i);
    expect(window.localStorage.getItem(RECENT_CHARACTERS_STORAGE_KEY)).toBeNull();
  });

  it("says Blizzard didn't answer on a 502", () => {
    mockQuery.mockReturnValue(query({ error: { status: 502, data: {} } }));
    renderAt("/wow-forever/character/test-character");
    expect(screen.getByRole("alert")).toHaveTextContent(/didn't answer/i);
  });

  it("shows the sheet's skeleton while Blizzard answers", () => {
    mockQuery.mockReturnValue(query({ isFetching: true }));
    renderAt("/wow-forever/character/test-character");
    expect(screen.getByTestId("character-sheet-skeleton")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Looking up/ })).toBeDisabled();
  });

  it("sets MGA's pages to the character's faction, class and level", () => {
    mockQuery.mockReturnValue(query({ data: CHARACTER }));
    renderAt("/wow-forever/character/test-character");
    fireEvent.click(screen.getByRole("button", { name: "Use for MGA's pages" }));
    const saved = JSON.parse(window.localStorage.getItem(PLAYER_SETTINGS_STORAGE_KEY) ?? "{}");
    expect(saved).toMatchObject({ faction: "A", classId: "warlock", level: 37, characterSlug: "test-character" });
    expect(screen.getByRole("button", { name: /MGA's pages use this character/ })).toBeDisabled();
  });

  it("offers the button again when settings saved before characters were remembered match but have no character", () => {
    window.localStorage.setItem(
      PLAYER_SETTINGS_STORAGE_KEY,
      JSON.stringify({ faction: "A", classId: "warlock", zoneId: null, level: 37, position: null }),
    );
    mockQuery.mockReturnValue(query({ data: CHARACTER }));
    renderAt("/wow-forever/character/test-character");
    expect(screen.getByRole("button", { name: "Use for MGA's pages" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Use for MGA's pages" }));
    expect(JSON.parse(window.localStorage.getItem(PLAYER_SETTINGS_STORAGE_KEY) ?? "{}").characterSlug).toBe("test-character");
  });

  it("says the Auction house compares with the character's gear", () => {
    mockQuery.mockReturnValue(query({ data: CHARACTER }));
    renderAt("/wow-forever/character/test-character");
    expect(screen.getByText(/Auction house compare items with this character's gear/)).toBeInTheDocument();
  });
});

describe("the stats panel", () => {
  it("opens a warlock on Spell, with what gear adds in green", () => {
    mockQuery.mockReturnValue(query({ data: CHARACTER }));
    renderAt("/wow-forever/character/test-character");
    const panel = screen.getByRole("region", { name: "Character stats" });
    expect(within(panel).getByRole("tab", { name: "Spell" })).toHaveAttribute("aria-selected", "true");
    expect(within(panel).getByText("6.37%")).toBeInTheDocument();
    expect(within(panel).getByText("Mana regen while casting")).toBeInTheDocument();
    expect(within(panel).queryByText("Haste")).not.toBeInTheDocument();
    const attributes = within(panel).getByLabelText("Attributes");
    expect(within(attributes).getByText("92")).toBeInTheDocument();
    expect(within(attributes).getByText(/\+18/)).toHaveTextContent("(+18 from gear, talents and buffs)");
    expect(within(panel).getByLabelText("Summary")).toHaveTextContent("Mana1,295");
    expect(within(panel).getByLabelText("Summary")).not.toHaveTextContent("Armor");
    expect(within(panel).queryByText("Run speed")).not.toBeInTheDocument();
    expect(within(panel).getByLabelText("Resistances")).toHaveTextContent("Shadow10");
  });

  it("remembers the picked tab; Melee shows only the hand holding a weapon", () => {
    mockQuery.mockReturnValue(query({ data: CHARACTER }));
    renderAt("/wow-forever/character/test-character");
    fireEvent.click(screen.getByRole("tab", { name: "Melee" }));
    const melee = screen.getByLabelText("Melee stats");
    expect(melee).toHaveTextContent("Main hand damage54 – 81");
    expect(melee).toHaveTextContent("Main hand DPS19.9");
    expect(melee).not.toHaveTextContent("Off hand");
    expect(JSON.parse(window.localStorage.getItem(CHARACTER_STATS_TAB_STORAGE_KEY) ?? "null")).toBe("melee");
  });

  it("moves between tabs with the arrow keys", () => {
    mockQuery.mockReturnValue(query({ data: CHARACTER }));
    renderAt("/wow-forever/character/test-character");
    const spell = screen.getByRole("tab", { name: "Spell" });
    fireEvent.keyDown(spell, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Defenses" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Defenses" })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("tab", { name: "Defenses" }), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Melee" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Melee" }), { key: "End" });
    expect(screen.getByRole("tab", { name: "Defenses" })).toHaveAttribute("aria-selected", "true");
  });

  it("opens a hunter on Ranged and a warrior on Melee", () => {
    mockQuery.mockReturnValue(query({ data: { ...CHARACTER, class_name: "Hunter" } }));
    const { unmount } = renderAt("/wow-forever/character/test-character");
    expect(screen.getByRole("tab", { name: "Ranged" })).toHaveAttribute("aria-selected", "true");
    unmount();
    mockQuery.mockReturnValue(query({ data: { ...CHARACTER, class_name: "Warrior" } }));
    renderAt("/wow-forever/character/test-character");
    expect(screen.getByRole("tab", { name: "Melee" })).toHaveAttribute("aria-selected", "true");
  });

  it("says how to get stats when Blizzard has none yet", () => {
    mockQuery.mockReturnValue(query({ data: { ...CHARACTER, stats: null } }));
    renderAt("/wow-forever/character/test-character");
    expect(screen.getByText(/doesn't have this character's stats yet/)).toBeInTheDocument();
    expect(screen.queryByRole("tablist", { name: "Stat group" })).not.toBeInTheDocument();
  });
});

describe("the talents panel", () => {
  async function talentsFor(data: CharacterResponse) {
    mockQuery.mockReturnValue(query({ data }));
    renderAt("/wow-forever/character/test-character");
    const panel = screen.getByRole("region", { name: "Talents" });
    await waitFor(() => expect(within(panel).queryByTestId("character-talents-skeleton")).not.toBeInTheDocument());
    return panel;
  }

  it("draws each tree as the game's grid with the character's ranks and a calculator link", async () => {
    const panel = await talentsFor(CHARACTER);
    const split = within(panel).getByTestId("character-talent-split");
    expect(split).toHaveTextContent("Affliction 28");
    expect(split).toHaveTextContent("Demonology 0");
    expect(split).toHaveTextContent("Destruction 0");
    const cells = within(panel).getAllByTestId("character-talent-cell");
    expect(cells.filter((cell) => cell.dataset.rank !== "0")).toHaveLength(10);
    expect(within(panel).getAllByTestId("talent-tree")).toHaveLength(3);
    expect(within(panel).getByRole("heading", { level: 3, name: "Affliction" })).toBeInTheDocument();
    const demonology = within(panel).getByRole("region", { name: "Demonology talents" });
    expect(within(demonology).getByTestId("talent-tree-points")).toHaveTextContent("0 points");
    expect(within(panel).getByRole("button", { name: "Suppression, rank 2 of 5" })).toHaveAttribute("data-state", "partial");
    expect(within(panel).getByRole("button", { name: "Improved Corruption, all ranks taken, rank 5 of 5" })).toHaveAttribute("data-state", "maxed");
    expect(within(panel).getByRole("link", { name: "Open in the talent calculator" })).toHaveAttribute(
      "href",
      "/wow-forever/talents/warlock?b=2-0250032003510133--&lvl=37",
    );
    expect(within(panel).queryByTestId("character-talents-unspent")).not.toBeInTheDocument();
  });

  it("opens a talent to the text of the rank the character has, and closes it again", async () => {
    const panel = await talentsFor(CHARACTER);
    const details = within(panel).getByTestId("character-talent-details");
    expect(details).toHaveTextContent("Tap a talent to see what it does.");
    const suppression = within(panel).getByRole("button", { name: "Suppression, rank 2 of 5" });
    fireEvent.click(suppression);
    expect(suppression).toHaveAttribute("aria-pressed", "true");
    expect(details).toHaveTextContent("Suppression");
    expect(details).toHaveTextContent("Rank 2/5");
    expect(details).toHaveTextContent(/2%/);
    fireEvent.click(suppression);
    expect(suppression).toHaveAttribute("aria-pressed", "false");
    expect(details).toHaveTextContent("Tap a talent to see what it does.");
    fireEvent.click(suppression);
    fireEvent.keyDown(suppression, { key: "Escape" });
    expect(details).toHaveTextContent("Tap a talent to see what it does.");
  });

  it("starts fresh on another character: nothing open", async () => {
    const answers: Record<string, ReturnType<typeof query>> = {
      "test-character": query({ data: CHARACTER }),
      "someone-else": query({ data: { ...CHARACTER, slug: "someone-else" } }),
    };
    mockQuery.mockImplementation((slug: string) => answers[slug] ?? query({}));
    renderAt("/wow-forever/character/test-character");
    const panel = screen.getByRole("region", { name: "Talents" });
    fireEvent.click(await within(panel).findByRole("button", { name: "Suppression, rank 2 of 5" }));
    expect(within(panel).getByTestId("character-talent-details")).toHaveTextContent("Rank 2/5");
    fireEvent.change(screen.getByLabelText(/character name/i), { target: { value: "Someone Else" } });
    fireEvent.click(screen.getByRole("button", { name: "Look up" }));
    expect(screen.getByTestId("location")).toHaveTextContent("/wow-forever/character/someone-else");
    const details = await within(screen.getByRole("region", { name: "Talents" })).findByTestId("character-talent-details");
    expect(details).toHaveTextContent("Tap a talent to see what it does.");
  });

  it("opens nothing for a talent position the trees don't have", () => {
    const trees = [{ talents: [] }] as unknown as Parameters<typeof pickedTalent>[0];
    expect(pickedTalent(trees, [[]], { tree: 0, talent: 4 })).toBeNull();
    expect(pickedTalent(trees, [[]], { tree: 2, talent: 0 })).toBeNull();
  });

  it("names a talent whose row isn't open yet for screen readers", async () => {
    const panel = await talentsFor(CHARACTER);
    const demonology = within(panel).getByRole("region", { name: "Demonology talents" });
    const locked = within(demonology).getAllByRole("button").filter((cell) => cell.dataset.state === "locked");
    expect(locked.length).toBeGreaterThan(0);
    expect(locked[0]).toHaveAccessibleName(/, not open yet, rank 0 of \d$/);
  });

  it("can't add or remove points: a click only opens the talent", async () => {
    const panel = await talentsFor(CHARACTER);
    const demonology = within(panel).getByRole("region", { name: "Demonology talents" });
    const open = within(demonology).getAllByRole("button").find((cell) => cell.dataset.state === "open");
    fireEvent.click(open!);
    fireEvent.contextMenu(open!);
    expect(open).toHaveAttribute("data-rank", "0");
    expect(within(demonology).getByTestId("talent-tree-points")).toHaveTextContent("0 points");
  });

  it("counts points not spent yet and links at the character's level", async () => {
    const panel = await talentsFor({ ...CHARACTER, level: 40 });
    expect(within(panel).getByTestId("character-talents-unspent")).toHaveTextContent("3 points not spent yet.");
    expect(within(panel).getByRole("link", { name: "Open in the talent calculator" })).toHaveAttribute(
      "href",
      expect.stringContaining("lvl=40"),
    );
  });

  it("counts talents missing from our trees and doesn't link a build it can't show whole", async () => {
    const picks = [...PICKS, { id: 999_999, rank: 1 }];
    const panel = await talentsFor({ ...CHARACTER, talents: { groups: [{ active: true, picks }] } });
    expect(within(panel).getByTestId("character-talents-unknown")).toHaveTextContent("1 talent isn't in our copy");
    expect(within(panel).queryByRole("link", { name: "Open in the talent calculator" })).not.toBeInTheDocument();
    expect(within(panel).getByTestId("character-talents-no-link")).toHaveTextContent(CALCULATOR_UNKNOWN_REASON);
  });

  it("counts a rank above the talent's top rank as unknown", async () => {
    const picks = [...PICKS.filter((pick) => pick.id !== 135456), { id: 135456, rank: 9 }];
    const panel = await talentsFor({ ...CHARACTER, talents: { groups: [{ active: true, picks }] } });
    expect(within(panel).getByTestId("character-talents-unknown")).toHaveTextContent("1 talent isn't in our copy");
    expect(within(panel).getByTestId("character-talents-no-link")).toBeInTheDocument();
  });

  it("explains a class it has no talent trees for", async () => {
    const panel = await talentsFor({ ...CHARACTER, class_name: "Monk" });
    expect(within(panel).getByTestId("character-talents-note")).toBeInTheDocument();
    expect(within(panel).queryByTestId("character-talent-set")).not.toBeInTheDocument();
  });

  it("says why there's no link when the calculator wouldn't take the build", async () => {
    const picks = [{ id: 135441, rank: 3 }]; // a tier 6 talent with nothing above it
    const panel = await talentsFor({ ...CHARACTER, talents: { groups: [{ active: true, picks }] } });
    expect(within(panel).queryByRole("link", { name: "Open in the talent calculator" })).not.toBeInTheDocument();
    expect(within(panel).getByTestId("character-talents-no-link")).toHaveTextContent(CALCULATOR_ILLEGAL_REASON);
  });

  it("heads each saved set when the character has two", async () => {
    const other = { active: false, picks: [{ id: 135456, rank: 1 }] };
    const panel = await talentsFor({ ...CHARACTER, talents: { groups: [{ active: true, picks: PICKS }, other] } });
    await waitFor(() => expect(within(panel).getAllByTestId("character-talent-set")).toHaveLength(2));
    expect(within(panel).getByRole("heading", { name: "Active talents" })).toBeInTheDocument();
    expect(within(panel).getByRole("heading", { name: "Other saved talents" })).toBeInTheDocument();
  });

  it("says Blizzard sent no talents and keeps the rest of the sheet", async () => {
    const failed = await talentsFor({ ...CHARACTER, talents: null });
    expect(within(failed).getByTestId("character-talents-note")).toHaveTextContent("Blizzard didn't send");
    expect(screen.getByRole("region", { name: "Character stats" })).toBeInTheDocument();
  });

  it("says no points are spent for a character under level 10", async () => {
    const panel = await talentsFor({ ...CHARACTER, level: 8, talents: { groups: [] } });
    expect(within(panel).getByTestId("character-talents-note")).toHaveTextContent("No talent points spent yet");
  });
});

describe("the professions panel", () => {
  function professionsFor(data: CharacterResponse) {
    mockQuery.mockReturnValue(query({ data }));
    renderAt("/wow-forever/character/test-character");
    return screen.getByRole("region", { name: "Professions" });
  }

  it("lists each profession's skill out of its rank's cap, all closed", () => {
    const panel = professionsFor(CHARACTER);
    expect(within(panel).getByRole("heading", { name: "Main professions" })).toBeInTheDocument();
    expect(within(panel).getByRole("heading", { name: "Secondary" })).toBeInTheDocument();
    const skills = within(panel).getAllByTestId("character-profession-skill").map((el) => el.textContent);
    expect(skills).toEqual(["60 / 150", "30 / 75", "187 / 225", "1 / 75"]);
    const tailoring = within(panel).getByRole("button", { name: /Tailoring/ });
    expect(tailoring).toHaveAttribute("aria-expanded", "false");
    expect(tailoring).toHaveTextContent("5 recipes known");
    // Fishing knows only "Fishing": nothing to open.
    expect(within(panel).queryByRole("button", { name: /Fishing/ })).not.toBeInTheDocument();
  });

  it("opens a crafting profession to its recipes by colour at the character's skill, and closes it", async () => {
    const panel = professionsFor(CHARACTER);
    const button = within(panel).getByRole("button", { name: /Tailoring/ });
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    const recipes = within(panel).getByRole("region", { name: "Tailoring recipes" });
    await waitFor(() => expect(within(recipes).getAllByTestId("character-recipe-group")).toHaveLength(5));
    const groups = within(recipes).getAllByTestId("character-recipe-group");
    expect(groups.map((group) => group.dataset.color)).toEqual(["orange", "yellow", "green", "grey", "other"]);
    expect(groups[0]).toHaveTextContent("Orange · 1");
    expect(groups[0]).toHaveTextContent("Handstitched Linen Britches");
    expect(groups[1]).toHaveTextContent("Brown Linen Pants");
    expect(groups[2]).toHaveTextContent("Brown Linen Vest");
    expect(groups[3]).toHaveTextContent("Gray · 1");
    expect(groups[4]).toHaveTextContent("Other · 1");
    expect(groups[4]).toHaveTextContent("Mystery Weave");
    expect(within(recipes).getByRole("link", { name: "Tailoring guide from 60" })).toHaveAttribute(
      "href",
      "/wow-forever/professions?p=tailoring&skill=60",
    );
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps one profession open at a time", () => {
    const panel = professionsFor(CHARACTER);
    fireEvent.click(within(panel).getByRole("button", { name: /Tailoring/ }));
    fireEvent.click(within(panel).getByRole("button", { name: /Cooking/ }));
    expect(within(panel).getByRole("button", { name: /Tailoring/ })).toHaveAttribute("aria-expanded", "false");
    expect(within(panel).getByRole("button", { name: /Cooking/ })).toHaveAttribute("aria-expanded", "true");
  });

  it("doesn't colour Disenchant: it gives no skill-ups", async () => {
    const panel = professionsFor(CHARACTER);
    fireEvent.click(within(panel).getByRole("button", { name: /Enchanting/ }));
    const recipes = within(panel).getByRole("region", { name: "Enchanting recipes" });
    await waitFor(() => expect(within(recipes).getAllByTestId("character-recipe-group").length).toBeGreaterThan(1));
    const other = within(recipes).getAllByTestId("character-recipe-group").find((group) => group.dataset.color === "other");
    expect(other).toHaveTextContent("Disenchant");
  });

  it("lists a profession we can't colour yet as one plain list, linking its guide", () => {
    const panel = professionsFor(CHARACTER);
    fireEvent.click(within(panel).getByRole("button", { name: /Cooking/ }));
    const recipes = within(panel).getByRole("region", { name: "Cooking recipes" });
    const groups = within(recipes).getAllByTestId("character-recipe-group");
    expect(groups).toHaveLength(1);
    expect(groups[0]).toHaveTextContent("Known recipes · 2");
    expect(within(groups[0]).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Beer Basted Boar Ribs",
      "Boiled Clams",
    ]);
    expect(within(recipes).getByRole("link", { name: "Cooking guide from 187" })).toHaveAttribute(
      "href",
      "/wow-forever/professions?p=cooking",
    );
  });

  it("says Blizzard sent no professions, or that the character has none", () => {
    const failed = professionsFor({ ...CHARACTER, professions: null });
    expect(within(failed).getByTestId("character-professions-note")).toHaveTextContent("Blizzard didn't send");
    expect(screen.getByRole("region", { name: "Talents" })).toBeInTheDocument();
  });

  it("says a character with no professions has learned none", () => {
    const panel = professionsFor({ ...CHARACTER, professions: { primaries: [], secondaries: [] } });
    expect(within(panel).getByTestId("character-professions-note")).toHaveTextContent("hasn't learned a profession");
  });

  it("colours a recipe as the game does: orange below yellow, green from half-way, gray at grey", () => {
    const pants = { yellow: 50, grey: 85 };
    expect(recipeColorAt(pants, 49)).toBe("orange");
    expect(recipeColorAt(pants, 50)).toBe("yellow");
    expect(recipeColorAt(pants, 68)).toBe("green");
    expect(recipeColorAt(pants, 85)).toBe("grey");
    expect(guideProfession(197)).toBe("tailoring");
    expect(guideProfession(12345)).toBeNull();
    expect(professionGuideHref("enchanting", 128)).toBe("/wow-forever/professions?p=enchanting&skill=128");
  });

  it("reads Blizzard's recipe ids as SkillLineAbility rows, never as spells", () => {
    // Live: Double-stitched Woolen Shoulders arrives as 2385, which is also Brown Linen Vest's spell.
    expect(recipeSpell(2385)).toBe(3848);
    expect(recipeSpell(2359)).toBe(2963);
    expect(recipeSpell(999999)).toBeNull();
    const colors = { "2385": [120, 160] } as const;
    const groups = groupKnownRecipes([{ id: 2385, name: "Double-stitched Woolen Shoulders" }], 148, colors);
    expect(groups).toEqual([{ color: "green", recipes: [{ id: 2385, name: "Double-stitched Woolen Shoulders" }] }]);
  });
});

describe("WowCharacterPage reputation", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  function reputationFor(data: CharacterResponse) {
    mockQuery.mockReturnValue(query({ data }));
    renderAt("/wow-forever/character/test-character");
    return screen.getByRole("region", { name: "Reputation" });
  }

  it("groups factions under the game's headers: own side first, shared next, the other side, then Other", () => {
    const panel = reputationFor(CHARACTER);
    const headers = within(panel)
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(headers).toEqual([
      "Alliance2 factions",
      "Steamwheedle Cartel3 factions",
      "Horde1 faction",
      "Other1 faction",
    ]);
  });

  it("opens the first header only, lists it alphabetically, and opens others beside it", () => {
    const panel = reputationFor(CHARACTER);
    const [alliance, steamwheedle] = within(panel).getAllByRole("button");
    expect(alliance).toHaveAttribute("aria-expanded", "true");
    expect(steamwheedle).toHaveAttribute("aria-expanded", "false");
    const allianceList = within(panel).getByRole("list", { name: "Alliance factions" });
    expect(within(allianceList).getAllByTestId("character-reputation").map((li) => li.textContent?.slice(0, 9))).toEqual([
      "Ironforge",
      "Stormwind",
    ]);
    fireEvent.click(steamwheedle);
    expect(alliance).toHaveAttribute("aria-expanded", "true");
    expect(steamwheedle).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(alliance);
    expect(alliance).toHaveAttribute("aria-expanded", "false");
  });

  it("shows progress and a bar below the cap, none at Exalted", () => {
    const panel = reputationFor(CHARACTER);
    const allianceList = within(panel).getByRole("list", { name: "Alliance factions" });
    const [ironforge, stormwind] = within(allianceList).getAllByTestId("character-reputation");
    expect(within(ironforge).getByTestId("character-reputation-standing")).toHaveTextContent("Honored");
    expect(within(ironforge).getByTestId("character-reputation-progress")).toHaveTextContent("7,888 / 12,000");
    expect(within(stormwind).getByTestId("character-reputation-standing")).toHaveTextContent("Exalted");
    expect(within(stormwind).queryByTestId("character-reputation-progress")).not.toBeInTheDocument();
  });

  it("warns that a hostile Steamwheedle town's guards attack, but not an unfriendly or friendly one's", () => {
    const panel = reputationFor(CHARACTER);
    fireEvent.click(within(panel).getByRole("button", { name: /Steamwheedle/ }));
    const list = within(panel).getByRole("list", { name: "Steamwheedle Cartel factions" });
    const [bootyBay, gadgetzan, ratchet] = within(list).getAllByTestId("character-reputation");
    expect(within(bootyBay).getByTestId("character-reputation-warning")).toHaveTextContent("guards attack you");
    expect(within(gadgetzan).queryByTestId("character-reputation-warning")).not.toBeInTheDocument();
    // Unfriendly: they won't deal with you, but don't attack.
    expect(ratchet).toHaveTextContent("Unfriendly");
    expect(within(ratchet).queryByTestId("character-reputation-warning")).not.toBeInTheDocument();
  });

  it("says Blizzard sent no reputations", () => {
    const failed = reputationFor({ ...CHARACTER, reputations: null });
    expect(within(failed).getByTestId("character-reputations-note")).toHaveTextContent("Blizzard didn't send");
  });

  it("says a character with no reputations has met no faction", () => {
    const panel = reputationFor({ ...CHARACTER, reputations: [] });
    expect(within(panel).getByTestId("character-reputations-note")).toHaveTextContent("hasn't met any faction");
    expect(within(panel).queryAllByTestId("character-reputation-group")).toHaveLength(0);
  });

  it("puts a Horde character's own headers first and skips header rows", () => {
    const groups = groupReputations(CHARACTER.reputations ?? [], "horde");
    expect(groups.map((group) => group.name)).toEqual(["Horde", "Steamwheedle Cartel", "Alliance", "Other"]);
    expect(groups.flatMap((group) => group.reputations).some((rep) => rep.id === 469)).toBe(false);
    expect(standingPercent({ id: 1, name: "x", standing: "Honored", tier: 5, value: 6000, max: 12000 })).toBe(50);
    expect(standingPercent({ id: 1, name: "x", standing: "Honored", tier: 5, value: -5, max: 12000 })).toBe(0);
  });
});

describe("WowCharacterPage PvP", () => {
  function pvpFor(data: CharacterResponse) {
    mockQuery.mockReturnValue(query({ data }));
    renderAt("/wow-forever/character/test-character");
    return screen.getByRole("region", { name: "PvP" });
  }

  it("starts closed with the rank and kills in the heading, and opens to the record", () => {
    const panel = pvpFor(CHARACTER);
    const toggle = within(panel).getByRole("button", { name: /PvP/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(within(panel).getByTestId("character-pvp-summary")).toHaveTextContent("Unranked · 21 honorable kills");
    expect(within(panel).getByTestId("character-pvp-rank")).not.toBeVisible();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(within(panel).getByTestId("character-pvp-rank")).toHaveTextContent("Ranks come from battlegrounds");
    expect(within(panel).getByTestId("character-pvp-kills")).toHaveTextContent("Most in Eastern Kingdoms (17)");
    expect(panel).toHaveTextContent("Deaths to players31");
    expect(panel).toHaveTextContent("Deaths to the other faction30");
    expect(within(panel).queryByTestId("character-pvp-none")).not.toBeInTheDocument();
  });

  it("says Blizzard sent no PvP record", () => {
    const failed = pvpFor({ ...CHARACTER, pvp: null });
    expect(within(failed).getByTestId("character-pvp-summary")).toHaveTextContent("Couldn't load");
    expect(within(failed).getByTestId("character-pvp-note")).toHaveTextContent("Blizzard didn't send");
  });

  it("leaves out deaths Blizzard didn't send, and doesn't call unknown deaths no PvP", () => {
    const unknown = {
      rank: 0, honorable_kills: 0, deaths_from_players: null, deaths_from_opposite_faction: null,
      top_honor_continent: null, top_honor_continent_kills: null,
    };
    const panel = pvpFor({ ...CHARACTER, pvp: unknown });
    fireEvent.click(within(panel).getByRole("button", { name: /PvP/ }));
    expect(panel).not.toHaveTextContent("Deaths to players");
    expect(within(panel).queryByTestId("character-pvp-none")).not.toBeInTheDocument();
    expect(within(panel).getByTestId("character-pvp-kills")).toHaveTextContent("0");
  });

  it("says when there's no PvP yet", () => {
    const quiet = {
      rank: 0, honorable_kills: 0, deaths_from_players: 0, deaths_from_opposite_faction: 0,
      top_honor_continent: null, top_honor_continent_kills: null,
    };
    const panel = pvpFor({ ...CHARACTER, pvp: quiet });
    fireEvent.click(within(panel).getByRole("button", { name: /PvP/ }));
    expect(within(panel).getByTestId("character-pvp-none")).toHaveTextContent("No PvP recorded yet");
  });

  it("labels ranks without guessing titles", () => {
    expect(pvpRankLabel(0)).toBe("Unranked");
    expect(pvpRankLabel(3)).toBe("Rank 3");
    expect(pvpSummary({ ...CHARACTER.pvp!, rank: 2, honorable_kills: 1 })).toBe("Rank 2 · 1 honorable kill");
  });
});

describe("WowCharacterPage collections", () => {
  function collectionsFor(data: CharacterResponse) {
    mockQuery.mockReturnValue(query({ data }));
    renderAt("/wow-forever/character/test-character");
    return screen.getByRole("region", { name: "Collections" });
  }

  it("starts closed with the counts, and opens to the names", () => {
    const panel = collectionsFor(CHARACTER);
    const toggle = within(panel).getByRole("button", { name: /Collections/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(within(panel).getByTestId("character-collections-summary")).toHaveTextContent("2 mounts, 2 pets");
    fireEvent.click(toggle);
    expect(within(panel).getByRole("list", { name: "Mounts" })).toHaveTextContent("Cerulean Prideclaw");
    expect(within(panel).getByRole("list", { name: "Pets" })).toHaveTextContent("Pachimari ×2");
  });

  it("says which list Blizzard didn't send and keeps the other", () => {
    const panel = collectionsFor({ ...CHARACTER, collections: { ...CHARACTER.collections, pets: null } });
    expect(within(panel).getByTestId("character-collections-summary")).toHaveTextContent("2 mounts");
    fireEvent.click(within(panel).getByRole("button", { name: /Collections/ }));
    expect(within(panel).getByTestId("character-pets-note")).toHaveTextContent("Blizzard didn't send");
    expect(within(panel).getByRole("list", { name: "Mounts" })).toBeInTheDocument();
  });

  it("says when there's nothing yet, and when nothing loaded", () => {
    const panel = collectionsFor({ ...CHARACTER, collections: { mounts: [], pets: [] } });
    fireEvent.click(within(panel).getByRole("button", { name: /Collections/ }));
    expect(panel).toHaveTextContent("No mounts yet.");
    expect(panel).toHaveTextContent("No pets yet.");
    expect(collectionsSummary({ mounts: null, pets: null })).toBe("Couldn't load");
    expect(collectionsSummary({ mounts: [], pets: [] })).toBe("0 mounts, 0 pets");
  });
});

describe("WowCharacterPage dungeons", () => {
  function dungeonsFor(data: CharacterResponse) {
    mockQuery.mockReturnValue(query({ data }));
    renderAt("/wow-forever/character/test-character");
    return screen.getByRole("region", { name: "Dungeons" });
  }

  it("starts open with done, not done and untracked rows in level order", () => {
    const panel = dungeonsFor(CHARACTER);
    expect(within(panel).getByRole("button", { name: /Dungeons/ })).toHaveAttribute("aria-expanded", "true");
    expect(within(panel).getByTestId("character-dungeons-summary")).toHaveTextContent("2 of 4 tracked done");
    expect(within(panel).getByTestId("character-dungeon-runs")).toHaveTextContent("Dungeons completed (final boss kills): 3");
    const rows = within(panel).getAllByTestId("character-dungeon-row");
    expect(rows.map((r) => r.getAttribute("data-status"))).toEqual(["done", "done", "untracked", "not-done", "untracked", "not-done"]);
    expect(rows[1]).toHaveTextContent("Done · 2 kills");
    expect(rows[1]).toHaveTextContent("Final boss Edwin VanCleef");
    expect(rows[2]).toHaveTextContent("Not tracked by Blizzard");
  });

  it("marks what fits now, what needs a higher level, and links Classic guides only", () => {
    const panel = dungeonsFor(CHARACTER);
    const rows = within(panel).getAllByTestId("character-dungeon-row");
    expect(within(rows[3]).getByTestId("character-dungeon-fits")).toHaveTextContent("Fits you now");
    // Untracked rows can fit too: the Drowned City (35–42) at 37.
    expect(within(rows[4]).getByTestId("character-dungeon-fits")).toBeInTheDocument();
    expect(within(panel).getAllByTestId("character-dungeon-fits")).toHaveLength(2);
    expect(rows[5]).toHaveTextContent("needs level 40");
    expect(rows[5]).toHaveClass("opacity-60");
    expect(rows[3]).not.toHaveClass("opacity-60");
    expect(within(rows[1]).getByRole("link", { name: "Deadmines" })).toHaveAttribute("href", "/wow-forever/dungeons/deadmines");
    expect(within(rows[0]).queryByRole("link")).toBeNull();
  });

  it("says when the dungeon kills didn't load", () => {
    const panel = dungeonsFor({ ...CHARACTER, dungeons: null });
    expect(within(panel).getByTestId("character-dungeons-summary")).toHaveTextContent("Couldn't load");
    expect(within(panel).getByTestId("character-dungeons-note")).toHaveTextContent("Blizzard didn't send");
    expect(within(panel).queryByTestId("character-dungeon-row")).toBeNull();
  });
});

describe("fitsNow", () => {
  const uldaman = CHARACTER.dungeons!.dungeons[3];
  const thanes = { ...CHARACTER.dungeons!.dungeons[0], kills: 0 };

  it("allows two levels either side of a dungeon's level, not three", () => {
    expect([32, 33, 37, 38].map((level) => fitsNow(uldaman, level))).toEqual([false, true, true, false]);
    expect([10, 11, 22, 23].map((level) => fitsNow(thanes, level))).toEqual([false, true, true, false]);
  });

  it("never fits below the level to enter, or once done", () => {
    expect(fitsNow({ ...uldaman, required_level: 34 }, 33)).toBe(false);
    expect(fitsNow({ ...uldaman, kills: 1 }, 35)).toBe(false);
  });
});

