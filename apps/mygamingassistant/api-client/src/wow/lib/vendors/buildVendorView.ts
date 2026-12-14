import { LEVELING_SPEC_ID } from "../../data/classes";
import { GEAR_SLOT_GROUPS } from "../../data/gear/gearSlotGroups";
import { GEAR_VIEW } from "../../data/gear/gearViews";
import { MAX_LEVEL } from "../../data/levelCap";
import { VENDOR_PICKS_PER_SLOT, VENDOR_SECTION_IDS, VENDOR_WORTH_PCT } from "../../data/vendors/vendorPageConfig";
import { canEquip } from "../../gear/gearFilters";
import { rankLeveling, scorer, type ItemScorer } from "../../gear/rankGear";
import { withEquipStats } from "../../gear/withEquipStats";
import { canBuyFrom } from "../../food/recipeSources";
import { upgradeFor } from "../auctionHouse/auctionUpgrade";
import { offHandClosedTo } from "../character/handsHeld";
import type { CharacterResponse } from "../../types/character/characterResponse";
import type { ClientItem } from "../../types/clientItem";
import type { ClientItemList } from "../../types/clientItemList";
import type { GearData } from "../../types/gearData";
import type { GearSlotGroup } from "../../types/gearSlotGroup";
import type { VerdictScoring } from "../../types/itemCompare/verdictScoring";
import type { GearVendor } from "../../types/vendors/gearVendor";
import type { VendorCard } from "../../types/vendors/vendorCard";
import type { VendorData } from "../../types/vendors/vendorData";
import type { VendorOffer } from "../../types/vendors/vendorOffer";
import type { VendorPick } from "../../types/vendors/vendorPick";
import type { VendorSectionId } from "../../types/vendors/vendorSectionId";
import type { VendorView } from "../../types/vendors/vendorView";
import type { VendorViewer } from "../../types/vendors/vendorViewer";

const PERCENT = 100;

/** The selected character's gear to compare with, when it is of the viewer's class. */
export interface WornGear {
  character: CharacterResponse;
  scoring: VerdictScoring | null;
}

interface Request {
  data: VendorData;
  list: ClientItemList;
  gear: GearData;
  viewer: VendorViewer;
  worn: WornGear | null;
  showAll: boolean;
}

/** Leveling weights below 60, the spec's own at 60 — as on Best gear. */
function viewerScorer(viewer: VendorViewer): ItemScorer {
  const leveling = viewer.level < MAX_LEVEL;
  return scorer({ classId: viewer.classId, specId: leveling ? LEVELING_SPEC_ID : viewer.specId }, leveling);
}

/** Slot card id -> the best score at this level among the items with a known source (PvP gear left out). */
function bestPerSlot({ list, gear, viewer }: Request, score: ItemScorer): Map<string, number> {
  const settings = {
    classId: viewer.classId,
    specId: viewer.specId,
    faction: viewer.faction,
    level: viewer.level,
    view: GEAR_VIEW.leveling,
    includePvp: false,
  };
  const { slots } = rankLeveling(list.items, gear, settings, viewer.level, score);
  return new Map(slots.map((s) => [s.group.id, s.top[0]?.score ?? 0]));
}

/** The first slot card the viewer can wear the item in now. */
function slotFor(item: ClientItem, viewer: VendorViewer): GearSlotGroup | undefined {
  if (item.requiredLevel > viewer.level) return undefined;
  return GEAR_SLOT_GROUPS.find((group) => canEquip(item, group, viewer.classId, viewer.level));
}

function sectionOf(pick: Pick<VendorPick, "offer" | "classicAsk">): VendorSectionId {
  return pick.offer.standing || pick.classicAsk ? "reputation" : "gold";
}

function termsKey(offer: VendorOffer): string {
  return `${offer.standing?.faction ?? ""}|${offer.standing?.standing ?? ""}|${offer.quests.join(",")}`;
}

/** Every item the viewer could buy and wear now, one entry per different set of terms. */
function candidatesFor(request: Request, score: ItemScorer): VendorPick[] {
  const { data, list, gear, viewer, worn } = request;
  const picks: VendorPick[] = [];
  for (const [id, sold] of data.items) {
    const listed = list.byId.get(id);
    if (!listed || listed.randomSuffix || gear.unobtainable.has(id)) continue;
    const item = withEquipStats(listed, gear.equipStats);
    const group = slotFor(item, viewer);
    if (!group) continue;
    const total = score(item, gear.clientBuild);
    if (total <= 0) continue;
    const byTerms = new Map<string, VendorOffer[]>();
    for (const offer of sold.offers) {
      const vendor = data.vendors.get(offer.npcId);
      if (!vendor || !canBuyFrom(vendor.faction, viewer.faction)) continue;
      byTerms.set(termsKey(offer), [...(byTerms.get(termsKey(offer)) ?? []), offer]);
    }
    for (const offers of byTerms.values()) {
      picks.push({
        item,
        group,
        score: total,
        pctOfBest: PERCENT,
        price: sold.price,
        offer: offers[0],
        offers,
        upgrade: worn ? upgradeFor(listed, { ...worn.character, level: viewer.level }, list.byId, worn.scoring) : null,
        classicAsk: sold.classicAsk,
      });
    }
  }
  return picks;
}

/** Each pick's share of the slot's best. A vendor item nothing else beats is the best itself. */
function withShare(picks: readonly VendorPick[], best: ReadonlyMap<string, number>): VendorPick[] {
  const top = new Map(best);
  for (const pick of picks) top.set(pick.group.id, Math.max(top.get(pick.group.id) ?? 0, pick.score));
  return picks.map((pick) => ({ ...pick, pctOfBest: Math.floor((pick.score / (top.get(pick.group.id) ?? pick.score)) * PERCENT) }));
}

/** A vendor often sells weaker versions of an item under the same name and terms: keep the strongest. */
function strongestByName(picks: readonly VendorPick[]): VendorPick[] {
  const seen = new Set<string>();
  return [...picks].sort(byScore).filter((pick) => {
    const key = `${pick.item.name}|${termsKey(pick.offer)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Worth a trip: an upgrade over what is worn, else close enough to the slot's best. */
function isWorthIt(pick: VendorPick): boolean {
  if (pick.upgrade?.kind === "needs-skill") return false;
  if (pick.upgrade?.kind === "slot-empty") return true;
  if (pick.upgrade?.kind === "verdict" && pick.upgrade.verdict) return pick.upgrade.verdict.kind === "upgrade";
  return pick.pctOfBest >= VENDOR_WORTH_PCT;
}

/** Nothing to buy: you wear one already (many are unique), or what's in your hands leaves no room for it. */
function ruledOut({ item }: VendorPick, worn: WornGear | null): boolean {
  if (!worn) return false;
  const { items } = worn.character;
  if (items.some((w) => w.item_id === item.id)) return true;
  const offHandOnly = item.slot === "off_hand" || item.slot === "held_in_off_hand";
  return offHandOnly && offHandClosedTo(items, item);
}

function byScore(a: VendorPick, b: VendorPick): number {
  return b.score - a.score || a.price - b.price || a.item.id - b.item.id;
}

/** The best few per slot, in character-sheet order. */
function topPerSlot(picks: readonly VendorPick[]): VendorPick[] {
  return GEAR_SLOT_GROUPS.flatMap((group) =>
    picks.filter((p) => p.group.id === group.id).sort(byScore).slice(0, VENDOR_PICKS_PER_SLOT),
  );
}

/** Picks sold by the same vendors share a card. */
function cardsFor(picks: readonly VendorPick[], vendors: ReadonlyMap<number, GearVendor>): VendorCard[] {
  const cards = new Map<string, VendorCard>();
  for (const pick of picks) {
    const ids = [...new Set(pick.offers.map((o) => o.npcId))].sort((a, b) => a - b);
    const key = ids.join("-");
    const card = cards.get(key) ?? {
      key,
      vendors: ids.flatMap((id) => vendors.get(id) ?? []).sort((a, b) => a.name.localeCompare(b.name)),
      picks: [],
    };
    card.picks.push(pick);
    cards.set(key, card);
  }
  // Most to buy first, then by name.
  return [...cards.values()].sort((a, b) => b.picks.length - a.picks.length || a.vendors[0].name.localeCompare(b.vendors[0].name));
}

/**
 * The vendors worth visiting: per slot the best few items on sale for gold alone and behind a
 * standing, grouped by who sells them. `showAll` lists every item the viewer can wear instead.
 */
export function buildVendorView(request: Request): VendorView {
  const score = viewerScorer(request.viewer);
  const all = withShare(candidatesFor(request, score), bestPerSlot(request, score));
  const sections = VENDOR_SECTION_IDS.map((id) => {
    const inSection = all.filter((p) => sectionOf(p) === id);
    const shown = request.showAll
      ? GEAR_SLOT_GROUPS.flatMap((g) => inSection.filter((p) => p.group.id === g.id).sort(byScore))
      : topPerSlot(strongestByName(inSection.filter((p) => isWorthIt(p) && !ruledOut(p, request.worn))));
    return { id, shown };
  });
  const shownItems = new Set(sections.flatMap((s) => s.shown.map((p) => p.item.id)));
  const shownVendors = new Set(sections.flatMap((s) => s.shown.flatMap((p) => p.offers.map((o) => o.npcId))));
  return {
    sections: sections
      .filter((s) => s.shown.length > 0)
      .map((s) => ({ id: s.id, cards: cardsFor(s.shown, request.data.vendors) })),
    itemCount: shownItems.size,
    vendorCount: shownVendors.size,
    hiddenCount: new Set(all.map((p) => p.item.id).filter((id) => !shownItems.has(id))).size,
  };
}
