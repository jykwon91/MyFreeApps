import type { SectionErrorProps } from "@platform/mobile";
import type { Property } from "@mybookkeeper/api-client/types/property/property";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";

export interface PropertySplitSectionProps {
  transaction: Transaction;
  /** Every property the workspace has, retired ones too; undefined until they've loaded. */
  properties: readonly Property[] | undefined;
  /** Set when the properties failed to load, with a way to try again. */
  loadError: SectionErrorProps | undefined;
}
