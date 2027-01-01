import { shoppingTotalText } from "@mygamingassistant/api-client/wow/crafting/shoppingView";
import { SHOPPING_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/shoppingText";
import type { ShoppingLine } from "@mygamingassistant/api-client/wow/types/crafting";

interface CraftShoppingTotalProps {
  lines: readonly ShoppingLine[];
  /** Undefined = no auction price for that line. */
  costOf: (line: ShoppingLine) => number | undefined;
}

/** "All of it at auction prices: ~31g 20s, not counting 2 items with no auction price." */
export default function CraftShoppingTotal({ lines, costOf }: CraftShoppingTotalProps) {
  const text = shoppingTotalText(lines, costOf);
  if (!text) return null;
  return (
    <p className="text-sm font-medium" data-testid="shopping-total">
      {SHOPPING_TEXT.total(text.cost, text.rest)}
    </p>
  );
}
