import type { SortDirection } from "@mybookkeeper/api-client/types/sort/SortDirection";
import type { TaxRelevantChoice } from "@mybookkeeper/api-client/types/transaction/TaxRelevantChoice";
import type { TransactionScope } from "@mybookkeeper/api-client/types/transaction/TransactionScope";
import type { TransactionStatus } from "@mybookkeeper/api-client/types/transaction/TransactionStatus";
import type { TransactionSortField } from "@mybookkeeper/api-client/types/transaction/TransactionSortField";
import type { TransactionType } from "@mybookkeeper/api-client/types/transaction/TransactionType";
import type { TransactionPeriod } from "./TransactionPeriod";
import type { TransactionView } from "./TransactionView";

export interface TransactionFilters {
  view: TransactionView;
  period: TransactionPeriod;
  /** One "YYYY-MM" month, which takes the place of the period while set. */
  month: string | null;
  /** The two days of a custom range, "YYYY-MM-DD", both set while the period is custom. */
  startDate: string | null;
  endDate: string | null;
  type: TransactionType | null;
  /** A property's id, or UNASSIGNED_PROPERTY for rows with none. */
  propertyId: string | null;
  category: string | null;
  /** A financial account's id: rows that moved money through it, on either side of a transfer. */
  accountId: string | null;
  vendor: string;
  /** Only rows in this status; links from money totals set "approved", the rows those totals count. */
  status: TransactionStatus | null;
  /** Only rows in the tax report, or only rows left out of it. */
  taxRelevant: TaxRelevantChoice | null;
  /** Only rows in this scope. */
  scope: TransactionScope | null;
  /** How the "All" view is ordered; the review queue is always newest first. */
  sortBy: TransactionSortField;
  sortDir: SortDirection;
}
