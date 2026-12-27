import { NOT_SOLD_YET } from "./autoPriceText";
import { formatPrice, parsePrice } from "./matPrices";
import type { AutoPrice } from "../types/autoPrice";

/** The field's text for a price in copper; empty when there is none. */
export function priceFieldText(copper: number | undefined): string {
  if (copper === undefined) return "";
  return formatPrice(copper);
}

/** What the field read, so a bare "35" (= 35 silver) is never a guess, or where the price in it came from. */
export function priceFieldHelper(
  text: string,
  auto: AutoPrice | undefined,
  autoSource: string,
  loaded: boolean,
): { message: string; invalid: boolean } {
  if (text.trim() !== "") {
    const copper = parsePrice(text);
    if (copper === null) return { message: "Try 1g 20s", invalid: true };
    if (copper !== auto?.copper) return { message: `= ${formatPrice(copper)} · your price`, invalid: false };
  }
  if (auto) return { message: autoSource, invalid: false };
  if (loaded) return { message: NOT_SOLD_YET, invalid: false };
  return { message: "", invalid: false };
}
