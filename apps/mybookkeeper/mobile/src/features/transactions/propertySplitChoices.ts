import type { Property } from "@mybookkeeper/api-client/types/property/property";
import type { TransactionPropertySplit } from "@mybookkeeper/api-client/types/transaction/TransactionPropertySplit";

/** The properties a split can share a transaction between: the active ones, plus any that already hold a share. */
export function splitChoices(properties: readonly Property[], splits: readonly TransactionPropertySplit[]): Property[] {
  const sharing = new Set(splits.flatMap((split) => (split.property_id ? [split.property_id] : [])));
  return properties.filter((property) => property.is_active || sharing.has(property.id));
}
