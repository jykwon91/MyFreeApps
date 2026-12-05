import type { Agent, Game, GameMap, Lineup, LineupPackage, MapDetail } from "@mygamingassistant/api-client/types/game";
import { agentRead, makeLineup, utilityTypeRead, zoneRead } from "@mygamingassistant/api-client/testSupport/lineupFixtures";

export const CS2: Game = { id: "00000000-0000-4000-8000-0000000000c2", slug: "cs2", name: "Counter-Strike 2", kind: "lineups", side_a_label: "T", side_b_label: "CT" };
export const WOW: Game = { id: "00000000-0000-4000-8000-0000000000b1", slug: "wow-forever", name: "World of Warcraft: Forever", kind: "companion", side_a_label: null, side_b_label: null };
export const VALORANT: Game = { id: "00000000-0000-4000-8000-0000000000a1", slug: "valorant", name: "Valorant", kind: "lineups", side_a_label: "Atk", side_b_label: "Def" };
export const GAMES: Game[] = [CS2, VALORANT, WOW];
/** A companion game the app has no screens for. */
export const OTHER_COMPANION: Game = { id: "00000000-0000-4000-8000-0000000000f9", slug: "farm-valley", name: "Farm Valley", kind: "companion", side_a_label: null, side_b_label: null };

export const MAPS: GameMap[] = [
  { id: "00000000-0000-4000-8000-0000000000e1", slug: "mirage", name: "Mirage", minimap_url: "https://img.example/mirage.png" },
  { id: "00000000-0000-4000-8000-0000000000e3", slug: "dust2", name: "Dust II", minimap_url: null },
  { id: "00000000-0000-4000-8000-0000000000e4", slug: "nuke", name: "Nuke", minimap_url: null },
];

export const MIRAGE: MapDetail = {
  id: "00000000-0000-4000-8000-0000000000e1",
  slug: "mirage",
  name: "Mirage",
  minimap_url: "https://img.example/mirage.png",
  zones: [zoneRead("A Site"), zoneRead("B Site"), zoneRead("Mid")],
  sites: [],
  utility_types: [
    { id: "u-smoke", slug: "smoke", name: "Smoke Grenade", agent_slug: null, placement: "thrown" },
    { id: "u-flash", slug: "flash", name: "Flashbang", agent_slug: null, placement: "thrown" },
  ],
  agents: [],
  present_utility_type_slugs: ["smoke", "flash"],
};

interface LineupSpec {
  id: string;
  target: string;
  stand: string;
  side: Lineup["side"];
  utility: "smoke" | "flash";
  technique?: string;
  title?: string;
}

/** A CS2 lineup with only what the screens read; the rest keeps its default. */
export function lineup({ id, target, stand, side, utility, technique, title }: LineupSpec): Lineup {
  return makeLineup({
    id,
    game_id: CS2.id,
    map_id: MIRAGE.id,
    title: title ?? `${target} ${stand}`,
    side,
    technique: technique ?? null,
    stand_screenshot_url: `https://img.example/${id}-stand.webp`,
    target_zone: zoneRead(target),
    stand_zone: zoneRead(stand),
    utility_type: utilityTypeRead(utility),
  });
}

/** The lineups' ids, which the app only opens when they look like the server's. */
export const LINEUP_IDS = ["7c1f0a52-62f4-4f0c-9c0f-6a1d2f6d3a01", "7c1f0a52-62f4-4f0c-9c0f-6a1d2f6d3a02", "7c1f0a52-62f4-4f0c-9c0f-6a1d2f6d3a03"] as const;

export const LINEUPS: Lineup[] = [
  lineup({ id: LINEUP_IDS[0], target: "A Site", stand: "Ramp", side: "side_a", utility: "smoke", technique: "Jumpthrow" }),
  lineup({ id: LINEUP_IDS[1], target: "A Site", stand: "Palace", side: "side_b", utility: "flash" }),
  lineup({ id: LINEUP_IDS[2], target: "Mid", stand: "Spawn", side: "side_a", utility: "smoke" }),
];

export const SOVA: Agent = agentRead("sova", "Initiator", "Sova");
export const KILLJOY: Agent = agentRead("killjoy", "Sentinel", "Killjoy");

export const ASCENT: MapDetail = {
  id: "00000000-0000-4000-8000-0000000000e2",
  slug: "ascent",
  name: "Ascent",
  minimap_url: "/minimaps/valorant/ascent.png",
  zones: [],
  sites: [],
  utility_types: [
    { id: "u-recon", slug: "recon-bolt", name: "Recon Bolt", agent_slug: "sova", placement: "thrown" },
    { id: "u-shock", slug: "shock-bolt", name: "Shock Bolt", agent_slug: "sova", placement: "thrown" },
    { id: "u-nano", slug: "nanoswarm", name: "Nanoswarm", agent_slug: "killjoy", placement: "placed" },
  ],
  agents: [SOVA, KILLJOY],
  present_utility_type_slugs: ["recon-bolt", "shock-bolt", "nanoswarm"],
};

function valorantLineup(id: string, target: string, ability: "recon-bolt" | "shock-bolt" | "nanoswarm", agent: Agent): Lineup {
  const name = ASCENT.utility_types.find((utility) => utility.slug === ability)?.name ?? ability;
  return makeLineup({
    id,
    title: `${target} ${name}`,
    side: "side_b",
    target_zone: zoneRead(target),
    stand_zone: zoneRead("Spawn"),
    utility_type: utilityTypeRead(ability, { name, agent }),
  });
}

export const VALORANT_LINEUPS: Lineup[] = [
  valorantLineup("v-1", "A Site", "recon-bolt", SOVA),
  valorantLineup("v-2", "B Site", "shock-bolt", SOVA),
  valorantLineup("v-3", "A Site", "nanoswarm", KILLJOY),
];

export const VALORANT_MAPS: GameMap[] = [{ id: ASCENT.id, slug: "ascent", name: "Ascent", minimap_url: null }];

export const PACKAGE_IDS = ["5b1f0a52-62f4-4f0c-9c0f-6a1d2f6d3b01", "5b1f0a52-62f4-4f0c-9c0f-6a1d2f6d3b02"] as const;

export const PACKAGES: LineupPackage[] = [
  { id: PACKAGE_IDS[0], name: "Full A exec", game_id: CS2.id, map_id: MIRAGE.id, side: "side_a", created_at: "2026-01-01T00:00:00Z", lineup_ids: [LINEUP_IDS[0], LINEUP_IDS[2]] },
  { id: PACKAGE_IDS[1], name: "Pistol round", game_id: VALORANT.id, map_id: ASCENT.id, side: "any", created_at: "2026-01-02T00:00:00Z", lineup_ids: [] },
];
