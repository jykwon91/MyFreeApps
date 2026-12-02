import type { Game, GameMap, Lineup, MapDetail } from "@mygamingassistant/api-client/types/game";

export const CS2: Game = { id: "g-cs2", slug: "cs2", name: "Counter-Strike 2", kind: "lineups", side_a_label: "T", side_b_label: "CT" };
export const WOW: Game = { id: "g-wow", slug: "wow-forever", name: "WoW Forever", kind: "companion", side_a_label: null, side_b_label: null };
export const GAMES: Game[] = [CS2, WOW];

export const MAPS: GameMap[] = [
  { id: "m-mirage", slug: "mirage", name: "mirage", minimap_url: "https://img.example/mirage.png" },
  { id: "m-dust2", slug: "dust2", name: "dust2", minimap_url: null },
  { id: "m-nuke", slug: "nuke", name: "nuke", minimap_url: null },
];

export const MIRAGE: MapDetail = {
  id: "m-mirage",
  slug: "mirage",
  name: "Mirage",
  minimap_url: "https://img.example/mirage.png",
  zones: [],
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
}

/** A lineup with only what the screens read; the rest of the server's fields stay unset. */
export function lineup({ id, target, stand, side, utility, technique }: LineupSpec): Lineup {
  const zone = (name: string) => ({ id: `z-${name}`, slug: name.toLowerCase().replace(" ", "-"), name, polygon_points: [] });
  return {
    id,
    title: `${target} ${stand}`,
    side,
    technique: technique ?? null,
    stand_screenshot_url: `https://img.example/${id}-stand.webp`,
    landing_screenshot_url: null,
    target_zone: zone(target),
    stand_zone: zone(stand),
    utility_type: { id: `u-${utility}`, slug: utility, name: utility, placement: "thrown", agent: null },
  } as unknown as Lineup;
}

export const LINEUPS: Lineup[] = [
  lineup({ id: "l-1", target: "A Site", stand: "Ramp", side: "side_a", utility: "smoke", technique: "Jumpthrow" }),
  lineup({ id: "l-2", target: "A Site", stand: "Palace", side: "side_b", utility: "flash" }),
  lineup({ id: "l-3", target: "Mid", stand: "Spawn", side: "side_a", utility: "smoke" }),
];
