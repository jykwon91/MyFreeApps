import { Link } from "react-router-dom";
import EquippedComparisonPanel from "@/games/wow-forever/components/itemCompare/EquippedComparisonPanel";
import { ITEM_COMPARE_COPY as COPY } from "@mygamingassistant/api-client/wow/data/itemCompare/itemCompareCopy";
import { ITEM_COMPARE_COLUMN_WIDTH } from "@mygamingassistant/api-client/wow/data/itemCompare/itemCompareStyles";
import { ITEM_TOOLTIP_NOTE } from "@mygamingassistant/api-client/wow/data/itemPages/itemTooltipStyles";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { isEquippableSlot } from "@mygamingassistant/api-client/wow/lib/itemCompare/comparisonSlots";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";

/**
 * Beside a gear item's stats: what you wear in its slot, or how to say who you are.
 * Nothing for items that aren't worn. Mounted only while the tooltip is open, so the
 * character is fetched (and cached) the first time one opens, never otherwise.
 */
export default function ItemCompareSection({ candidate }: { candidate: ClientItem }) {
  const [{ characterSlug }] = usePlayerSettings();
  if (!isEquippableSlot(candidate.slot)) return null;
  if (characterSlug === null) {
    return (
      <p className={`${ITEM_TOOLTIP_NOTE} ${ITEM_COMPARE_COLUMN_WIDTH}`} data-testid="item-compare-no-character">
        {COPY.noCharacter}{" "}
        <Link to={COPY.characterLookupPath} className="underline underline-offset-2">
          {COPY.noCharacterLink}
        </Link>
      </p>
    );
  }
  return <EquippedComparisonPanel candidate={candidate} slug={characterSlug} />;
}
