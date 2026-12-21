import EmptyState from "@/shared/components/ui/EmptyState";
import type { ListLoadMode } from "@/shared/types/list-load-mode";
import type { PendingReceipt } from "@mybookkeeper/api-client/types/lease/pending-receipt";
import { PENDING_RECEIPT_MESSAGES } from "@/shared/lib/pending-receipt-messages";
import PendingReceiptRow from "./PendingReceiptRow";

export interface PendingReceiptsListBodyProps {
  mode: ListLoadMode;
  receipts: readonly PendingReceipt[];
  canSend: boolean;
  /** The organization sends receipts automatically, so an empty list means all are on their way. */
  autoSending: boolean;
}

export default function PendingReceiptsListBody({ mode, receipts, canSend, autoSending }: PendingReceiptsListBodyProps) {
  switch (mode) {
    case "loading":
      // The page shows its full-page skeleton instead.
      return null;
    case "error":
      // The page's ListPagesErrorAlert says the receipts couldn't load.
      return null;
    case "empty":
      if (autoSending) {
        return <EmptyState message={PENDING_RECEIPT_MESSAGES.autoSendEmpty} />;
      }
      return (
        <EmptyState message="When you attribute a rent payment to a tenant, I'll queue a receipt here for you to review and send." />
      );
    case "list":
      return (
        <div className="bg-card border rounded-lg p-4 divide-y">
          {receipts.map((receipt) => (
            <PendingReceiptRow key={receipt.id} receipt={receipt} canSend={canSend} />
          ))}
        </div>
      );
  }
}
