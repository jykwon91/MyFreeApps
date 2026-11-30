import type { Property } from "@mybookkeeper/api-client/types/property/property";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";

export interface PropertySplitSectionProps {
  transaction: Transaction;
  properties: readonly Property[];
}
