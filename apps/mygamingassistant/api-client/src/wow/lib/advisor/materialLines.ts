/** A craft's materials, with how many and what they cost at today's prices. Pure. */
import { formatMoney } from "../../gold/goldFarms";
import type { AdviceLine } from "../../types/advisor/adviceLine";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { CraftReagent } from "../../types/crafting";

export function materialLines({ prices }: Pick<AdvisorInput, "prices">, reagents: readonly CraftReagent[]): AdviceLine[] {
  if (reagents.length === 0) return [];
  let total = 0;
  let unpriced = false;
  const refs = reagents.map(({ id, name, count }) => {
    const price = prices?.byId.get(id);
    if (price) total += price.marketValue * count;
    else unpriced = true;
    return { kind: "item" as const, id, name, count, note: price ? `${formatMoney(price.marketValue * count)}` : "no auction price" };
  });
  return [{ text: unpriced ? "Materials" : `Materials, about ${formatMoney(total)} on the auction house`, refs }];
}
