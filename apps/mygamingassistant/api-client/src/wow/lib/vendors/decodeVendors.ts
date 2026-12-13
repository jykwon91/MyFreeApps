import { FACTION, type Faction, type PlayerFaction } from "../../types/worldMap";
import type { GearVendor } from "../../types/vendors/gearVendor";
import type { StandingAsk } from "../../types/vendors/standingAsk";
import type { VendorData } from "../../types/vendors/vendorData";
import type { VendorItem } from "../../types/vendors/vendorItem";
import type { VendorItemsFile } from "../../types/vendors/vendorItemsFile";
import type { VendorOffer } from "../../types/vendors/vendorOffer";
import type { VendorPlace } from "../../types/vendors/vendorPlace";
import type { VendorSourcesFile } from "../../types/vendors/vendorSourcesFile";

const SIDES: ReadonlySet<string> = new Set(Object.values(FACTION));

function sideOf(value: string): Faction {
  if (!SIDES.has(value)) throw new Error(`Vendor sources: unknown side "${value}"`);
  return value as Faction;
}

function zoneName(sources: VendorSourcesFile, zoneId: number): string {
  const name = sources.zones[String(zoneId)];
  if (!name) throw new Error(`Vendor sources: unknown zone ${zoneId}`);
  return name;
}

function placeOf(sources: VendorSourcesFile, [zone, subzone, x, y]: VendorSourcesFile["npcs"][string][3][number]): VendorPlace {
  if (zone === null || x === null || y === null) return { kind: "instance", name: subzone };
  return { kind: "spot", zoneId: zone, zoneName: zoneName(sources, zone), subzone, x, y };
}

/** Join the Forever item facts with the Classic vendor list. */
export function decodeVendors(items: VendorItemsFile, sources: VendorSourcesFile): VendorData {
  const ask = ([faction, index]: [string, number]): StandingAsk => ({ faction, standing: items.standings[index] });
  const vendors = new Map<number, GearVendor>();
  for (const [id, [name, title, side, places]] of Object.entries(sources.npcs)) {
    vendors.set(Number(id), { npcId: Number(id), name, title, faction: sideOf(side), places: places.map((p) => placeOf(sources, p)) });
  }
  const decoded = new Map<number, VendorItem>();
  for (const [id, rows] of Object.entries(sources.items)) {
    const facts = items.items[id];
    // No row = the Forever files give no facts for the item, so there is no price to show.
    if (!facts) continue;
    const [price, faction, standingIndex] = facts;
    const own = faction ? ask([faction, standingIndex]) : null;
    const offers = rows.map(([npcId, stock, restockMinutes, standings, quests]): VendorOffer => {
      const fromVendor = standings.length > 0 ? ask(standings[0]) : null;
      const standing = own ?? fromVendor;
      let standingFrom: VendorOffer["standingFrom"] = null;
      if (own) standingFrom = "client";
      else if (fromVendor) standingFrom = "classic";
      return { npcId, stock, restockMinutes, standing, standingFrom, quests };
    });
    const classic = sources.classicAsks[id];
    decoded.set(Number(id), { price, classicAsk: classic ? ask(classic) : null, offers });
  }
  const halls = sources.halls.map(([side, name, zoneId, , x, y]) => ({
    faction: sideOf(side) as PlayerFaction,
    name,
    zoneId,
    zoneName: zoneName(sources, zoneId),
    x,
    y,
  }));
  return { items: decoded, vendors, halls };
}
