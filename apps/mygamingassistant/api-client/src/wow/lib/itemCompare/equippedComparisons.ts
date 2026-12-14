import { itemsBySlot } from "../character/characterGear";
import { compareItems } from "./compareItems";
import { comparisonSlots } from "./comparisonSlots";
import { upgradeVerdict } from "./upgradeVerdict";
import type { CharacterItem } from "../../types/character/characterItem";
import type { ClientItem } from "../../types/clientItem";
import type { EquippedComparison } from "../../types/itemCompare/equippedComparison";
import type { ItemDelta } from "../../types/itemCompare/itemDelta";
import type { UpgradeVerdict } from "../../types/itemCompare/upgradeVerdict";
import type { VerdictScoring } from "../../types/itemCompare/verdictScoring";

/** One worn item before its verdict: its game-file record and delta, or null when its stats are unknown. */
interface Compared {
  worn: CharacterItem;
  replacesTwoHander: boolean;
  known: ClientItem | null;
  delta: ItemDelta | null;
}

function hidesSpellPower(delta: ItemDelta | null): boolean {
  return delta !== null && delta.spellPowerUnknown;
}

function countsOnlyStats(delta: ItemDelta | null): boolean {
  return delta !== null && (delta.otherEffects || delta.damageNotCompared);
}

/**
 * The equipped items `candidate` is compared with, each with what changes. An equipped item the
 * game files can't give fixed stats for (not listed, or a random "of the …" suffix) is returned
 * as unknown rather than guessed; so is every one when the candidate's own stats are unknown.
 * Empty slots are left out.
 *
 * With `score`, known comparisons also say whether the candidate is an upgrade. A two-hander is
 * judged once, on the first block, against both hands together (none if either is unknown); an
 * off-hand item against a worn two-hander gets none, since that swap also needs a main hand.
 * Nor does a pair where either item is a caster weapon whose spell power the game files leave out:
 * that spell power is often most of the item's worth, so a verdict without it points the wrong way.
 * The same goes for unlisted weapon damage when the scorer's weights count damage.
 */
export function equippedComparisons(
  candidate: ClientItem,
  equipped: readonly CharacterItem[],
  itemsById: ReadonlyMap<number, ClientItem>,
  scoring: Pick<VerdictScoring, "score" | "misses"> | null = null,
): EquippedComparison[] {
  const bySlot = itemsBySlot(equipped);
  const compared = comparisonSlots(candidate.slot, bySlot).flatMap(({ slot, replacesTwoHander }): Compared[] => {
    const worn = bySlot.get(slot);
    if (!worn) return [];
    const found = itemsById.get(worn.item_id);
    const known = found && !found.randomSuffix && !candidate.randomSuffix ? found : null;
    return [{ worn, replacesTwoHander, known, delta: known ? compareItems(candidate, known) : null }];
  });
  const bothHands = candidate.slot === "two_hand" && compared.length > 1;

  /** True when the verdict would rest on a number the game files don't give. */
  function unjudgeable({ known, delta }: Compared): boolean {
    return hidesSpellPower(delta) || !known || !!scoring?.misses(candidate) || !!scoring?.misses(known);
  }

  function verdictFor(entry: Compared, index: number): UpgradeVerdict | null {
    if (!scoring || !entry.known || entry.replacesTwoHander) return null;
    const { score } = scoring;
    if (!bothHands) return unjudgeable(entry) ? null : upgradeVerdict(score(candidate), score(entry.known), countsOnlyStats(entry.delta));
    if (index > 0 || compared.some(unjudgeable)) return null;
    const wornScore = compared.reduce((sum, c) => sum + (c.known ? score(c.known) : 0), 0);
    return upgradeVerdict(score(candidate), wornScore, compared.some((c) => countsOnlyStats(c.delta)), true);
  }

  return compared.map((entry, index): EquippedComparison => {
    const { worn, replacesTwoHander, known, delta } = entry;
    if (!known || !delta) {
      return { kind: "unknown", equipped: worn, replacesTwoHander, reason: candidate.randomSuffix ? "candidate" : "equipped" };
    }
    return { kind: "known", equipped: worn, replacesTwoHander, delta, verdict: verdictFor(entry, index) };
  });
}
