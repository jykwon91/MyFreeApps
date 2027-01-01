import type { Mortgage } from "@mybookkeeper/api-client/types/mortgage/mortgage";

/** Its property and its lender, the way the website's mortgage picker words it; the id when it has neither. */
export function mortgageChoiceLabel(mortgage: Pick<Mortgage, "id" | "property_name" | "lender">): string {
  return [mortgage.property_name, mortgage.lender].filter(Boolean).join(" — ") || mortgage.id;
}
