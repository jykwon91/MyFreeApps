import { useId } from "react";
import { Switch, extractErrorMessage, showError, showSuccess } from "@platform/ui";
import { useSetReceiptAutoSendMutation } from "@mybookkeeper/api-client/store/rentReceiptsApi";
import { PENDING_RECEIPT_MESSAGES } from "@/shared/lib/pending-receipt-messages";

export interface ReceiptAutoSendCardProps {
  enabled: boolean;
  /** Owners and admins; everyone else sees the setting but can't change it. */
  canChange: boolean;
  /** Whether Gmail can send right now; when it can't, receipts wait and are retried. */
  gmailReady: boolean;
}

export default function ReceiptAutoSendCard({ enabled, canChange, gmailReady }: ReceiptAutoSendCardProps) {
  const labelId = useId();
  const hintId = useId();
  const [setAutoSend, { isLoading }] = useSetReceiptAutoSendMutation();

  async function handleChange(next: boolean) {
    try {
      await setAutoSend({ enabled: next }).unwrap();
      showSuccess(next ? PENDING_RECEIPT_MESSAGES.autoSendOn : PENDING_RECEIPT_MESSAGES.autoSendOff);
    } catch (err) {
      showError(`${PENDING_RECEIPT_MESSAGES.autoSendFailed}: ${extractErrorMessage(err)}. Try again.`);
    }
  }

  return (
    <div data-testid="receipt-auto-send-card" className="bg-card border rounded-lg p-4 flex items-start justify-between gap-4">
      <div className="min-w-0 space-y-1">
        <p id={labelId} className="text-sm font-medium">{PENDING_RECEIPT_MESSAGES.autoSendLabel}</p>
        <p id={hintId} className="text-xs text-muted-foreground">
          {PENDING_RECEIPT_MESSAGES.autoSendHint}
          {!canChange && <span data-testid="receipt-auto-send-admin-only"> {PENDING_RECEIPT_MESSAGES.autoSendAdminOnly}</span>}
        </p>
        {enabled && !gmailReady && (
          <p data-testid="receipt-auto-send-gmail-note" className="text-xs text-muted-foreground">
            {PENDING_RECEIPT_MESSAGES.autoSendGmailNotReady}
          </p>
        )}
      </div>
      <Switch
        aria-labelledby={labelId}
        aria-describedby={hintId}
        data-testid="receipt-auto-send-switch"
        checked={enabled}
        disabled={!canChange}
        isLoading={isLoading}
        onCheckedChange={handleChange}
      />
    </div>
  );
}
