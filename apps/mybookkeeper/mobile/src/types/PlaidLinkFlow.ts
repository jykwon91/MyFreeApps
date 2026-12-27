import type { PlaidLinkBeginOptions } from "./PlaidLinkBeginOptions";
import type { PlaidPendingConnection } from "@mybookkeeper/api-client/types/plaid/plaid-pending-connection";

export interface PlaidLinkFlow {
  /** Opens Plaid Link for a new bank (null), or on a connection to reconnect it or add its investments. Ignored while one is already opening or open. */
  begin: (itemId: string | null, options?: PlaidLinkBeginOptions) => void;
  /** What Link is open for: a connection id, null for a new bank, undefined when it isn't. */
  starting: string | null | undefined;
  /** Link finished for a new bank; the person still says what each account is. */
  pending: PlaidPendingConnection | null;
  clearPending: () => void;
}
