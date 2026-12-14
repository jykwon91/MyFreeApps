/**
 * Per-row upgrade comparisons for the Auction House results table.
 * Pure: no state, no side effects.
 */
import { canWear } from "../../gear/gearFilters";
import { characterClassId } from "../character/characterClassId";
import { characterSkills, lacksSkill, needsText, unknownNeeds } from "../professions/skillRequirement";
import { equippedComparisons } from "../itemCompare/equippedComparisons";
import { isEquippableSlot } from "../itemCompare/comparisonSlots";
import type { CharacterResponse } from "../../types/character/characterResponse";
import type { ClientItem } from "../../types/clientItem";
import type { EquippedComparison } from "../../types/itemCompare/equippedComparison";
import type { UpgradeVerdict } from "../../types/itemCompare/upgradeVerdict";
import type { VerdictScoring } from "../../types/itemCompare/verdictScoring";
import type { AuctionUpgrade } from "../../types/auctionHouse/auctionUpgrade";
import type { AuctionPrice } from "../../types/auctionPrice";
import type { SortDirection } from "../../types/professionTiers/sortDirection";

/** Numeric score for sorting: bigger = better (biggest upgrade first). Non-finite = no comparison. */
export function upgradeNumericScore(upgrade: AuctionUpgrade | undefined): number {
  if (!upgrade || upgrade.kind !== "verdict" || !upgrade.verdict) return -Infinity;
  const { verdict } = upgrade;
  if (verdict.kind === "same") return 0;
  // pct is positive for upgrades, negative for downgrades (from upgradeVerdict.ts).
  return verdict.pct ?? (verdict.kind === "upgrade" ? 1 : -1);
}

/**
 * Among multiple comparisons (e.g. two rings), pick the one that maximises upgrade potential
 * — i.e. compare against the weaker of the two equipped items.
 * Prefers known comparisons over unknown (can still show the equipped item without a verdict).
 */
function bestComparison(comparisons: readonly EquippedComparison[]): EquippedComparison | null {
  if (comparisons.length === 0) return null;
  if (comparisons.length === 1) return comparisons[0];

  function compScore(c: EquippedComparison): number {
    if (c.kind === "unknown") return -Infinity - 1; // known > unknown
    if (!c.verdict) return -Infinity; // known but unscored: above unknown, below any verdict
    const v: UpgradeVerdict = c.verdict;
    if (v.kind === "same") return 0;
    return v.pct ?? (v.kind === "upgrade" ? 1 : -1);
  }

  return comparisons.reduce((best, current) => (compScore(current) > compScore(best) ? current : best));
}

/** How one item compares with what the character wears. */
export function upgradeFor(
  candidate: ClientItem,
  character: CharacterResponse,
  itemsById: ReadonlyMap<number, ClientItem>,
  scoring: VerdictScoring | null,
): AuctionUpgrade {
  if (!isEquippableSlot(candidate.slot)) return { kind: "not-equippable" };

  const classId = characterClassId(character.class_name);
  // Proficiencies as they'll be at the level the item needs: heavy armour is learned at 40.
  const wearLevel = Math.max(character.level, candidate.requiredLevel);
  if (classId && !canWear(candidate, classId, wearLevel)) return { kind: "cant-use" };
  const requires = scoring?.requiresOf(candidate.id) ?? null;
  const skills = characterSkills(character);
  if (requires && lacksSkill(requires, skills)) return { kind: "needs-skill", needs: needsText(requires) };
  // After the profession: reaching the level alone wouldn't get them a profession item.
  if (candidate.requiredLevel > character.level) return { kind: "needs-level", level: candidate.requiredLevel };
  const needs = unknownNeeds(requires, skills);

  const comparisons = equippedComparisons(candidate, character.items, itemsById, scoring);
  const best = bestComparison(comparisons);
  if (!best) return { kind: "slot-empty", needs };
  if (best.kind === "unknown") return { kind: "unknown-stats" };
  return {
    kind: "verdict",
    verdict: best.verdict,
    equippedItemId: best.equipped.item_id,
    equippedName: best.equipped.name,
    needs,
  };
}

/**
 * Builds a map of item id → upgrade comparison for every Auction House result row.
 * Items not in the game file database (`itemsById`) are omitted (no entry = can't compare).
 */
export function buildUpgradeMap(
  prices: readonly AuctionPrice[],
  character: CharacterResponse,
  itemsById: ReadonlyMap<number, ClientItem>,
  scoring: VerdictScoring | null,
): Map<number, AuctionUpgrade> {
  const map = new Map<number, AuctionUpgrade>();
  for (const price of prices) {
    const candidate = itemsById.get(price.itemId);
    if (!candidate) continue; // not in game files — omit rather than show "unknown"
    map.set(price.itemId, upgradeFor(candidate, character, itemsById, scoring));
  }
  return map;
}

/** A sorted copy of `items` by upgrade percentage. Non-finite scores (non-gear, can't-use, needs a higher level) sort last. */
export function sortByUpgrade(
  items: readonly AuctionPrice[],
  upgradeMap: ReadonlyMap<number, AuctionUpgrade>,
  dir: SortDirection,
): AuctionPrice[] {
  return [...items].sort((a, b) => {
    const aScore = upgradeNumericScore(upgradeMap.get(a.itemId));
    const bScore = upgradeNumericScore(upgradeMap.get(b.itemId));
    // Items with no comparison always last, regardless of direction.
    const aFinite = Number.isFinite(aScore);
    const bFinite = Number.isFinite(bScore);
    if (!aFinite && !bFinite) return a.name.localeCompare(b.name) || a.itemId - b.itemId;
    if (!aFinite) return 1;
    if (!bFinite) return -1;
    const diff = dir === "asc" ? aScore - bScore : bScore - aScore;
    return diff || a.name.localeCompare(b.name) || a.itemId - b.itemId;
  });
}
