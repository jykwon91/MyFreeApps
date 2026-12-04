import type { WowRegion } from "../../types/wowRegion";

/** Blizzard's own server status page for a region. */
export function blizzardStatusUrl(region: WowRegion): string {
  return `https://worldofwarcraft.blizzard.com/en-us/game/status/${region}`;
}
