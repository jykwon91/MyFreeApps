import { auctionValueText } from "@mygamingassistant/api-client/wow/lib/gold/farmCardText";
import { NO_AUCTION_PRICE_TEXT } from "@mygamingassistant/api-client/wow/lib/itemPages/craftedPriceText";
import type { FarmPart } from "@mygamingassistant/api-client/wow/types/gold/farmPart";
import type { FarmSpan } from "../types/FarmSpan";

function spanOf(part: FarmPart): FarmSpan | null {
  if (part.kind === "item") return null;
  if (part.kind === "text") return { text: part.text, isStrong: part.strong === true, isItalic: false };
  // What the auction house pays stands out; "no auction price" is quieter, and never 0.
  if (part.copper === undefined) return { text: ` (${NO_AUCTION_PRICE_TEXT})`, isStrong: false, isItalic: true };
  return { text: auctionValueText(part.copper), isStrong: true, isItalic: false };
}

/** The parts' words as styled runs. The first loses its leading space and the last its trailing one: the row's gap is the space beside an item. */
export function farmSpans(parts: readonly FarmPart[]): FarmSpan[] {
  const spans = parts.map(spanOf).filter((span): span is FarmSpan => span !== null);
  return spans.map((span, index) => {
    const start = index === 0 ? span.text.trimStart() : span.text;
    return { ...span, text: index === spans.length - 1 ? start.trimEnd() : start };
  });
}
