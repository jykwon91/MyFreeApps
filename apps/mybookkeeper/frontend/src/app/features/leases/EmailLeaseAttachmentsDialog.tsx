import { DEMO_EMAIL_REFUSED } from "@mybookkeeper/api-client/constants/demoRefusal";
import { leaseEmailTooMany } from "@mybookkeeper/api-client/constants/leaseEmailLimits";
import { isDemoRefusal } from "@mybookkeeper/api-client/utils/isDemoRefusal";
import { leaseEmailRateLimit } from "@mybookkeeper/api-client/utils/leaseEmailRateLimit";
import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Button, LoadingButton, ModalDialog, showError, showSuccess } from "@platform/ui";
import { useEmailSignedLeaseToTenantMutation } from "@mybookkeeper/api-client/store/signedLeasesApi";
import type { SignedLeaseAttachment } from "@mybookkeeper/api-client/types/lease/signed-lease-attachment";

export interface EmailLeaseAttachmentsDialogProps {
  leaseId: string;
  attachments: SignedLeaseAttachment[];
  onClose: () => void;
}

const FALLBACK_ERROR = "Couldn't queue the tenant email. Want to try again?";

function rejectionMessage(err: unknown): string | null {
  const limit = leaseEmailRateLimit(err);
  if (limit) return leaseEmailTooMany(limit.retryAfterSeconds);
  const e = err as { status?: number; data?: { detail?: unknown } } | null;
  const detail = e?.data?.detail;
  return e?.status === 422 && typeof detail === "string" && detail !== "applicant_email_missing" ? detail : null;
}

/**
 * Pick which of the lease's files go in the tenant email.
 *
 * Every file that can be sent starts checked, so confirming without touching
 * anything sends what the plain "Email to tenant" always sent. A file whose
 * stored copy is missing can't be attached and is shown disabled.
 */
export default function EmailLeaseAttachmentsDialog({ leaseId, attachments, onClose }: EmailLeaseAttachmentsDialogProps) {
  const [emailLease, { isLoading }] = useEmailSignedLeaseToTenantMutation();
  const [selected, setSelected] = useState<ReadonlySet<string>>(
    () => new Set(attachments.filter((a) => a.is_available).map((a) => a.id)),
  );

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  const sendableIds = attachments.filter((a) => selected.has(a.id)).map((a) => a.id);

  async function handleSend() {
    if (sendableIds.length === 0) return;
    try {
      await emailLease({ leaseId, attachmentIds: sendableIds }).unwrap();
      showSuccess("Email queued — should arrive in a few minutes.");
      onClose();
    } catch (err) {
      showError(isDemoRefusal(err) ? DEMO_EMAIL_REFUSED : (rejectionMessage(err) ?? FALLBACK_ERROR));
    }
  }

  return (
    <ModalDialog
      testId="email-lease-attachments-dialog"
      onClose={onClose}
      preventClose={isLoading}
      hasDescription
      panelClassName="bg-card rounded-lg shadow-lg p-6 w-full max-w-md space-y-4"
    >
      <div className="space-y-1">
        <Dialog.Title className="text-base font-semibold">Email to tenant</Dialog.Title>
        <Dialog.Description className="text-sm text-muted-foreground">
          Choose the documents to attach.
        </Dialog.Description>
      </div>

      <ul className="space-y-2" data-testid="email-lease-attachments-list">
        {attachments.map((a) => (
          <li key={a.id}>
            <label className="flex items-center gap-3 min-h-[44px] px-3 border rounded-md text-sm cursor-pointer">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0"
                data-testid={`email-lease-attachment-${a.id}`}
                checked={selected.has(a.id)}
                disabled={!a.is_available || isLoading}
                onChange={() => toggle(a.id)}
              />
              <span className="min-w-0 break-words">
                {a.filename}
                {a.is_available ? null : (
                  <span className="block text-xs text-muted-foreground">File missing — re-upload it to send it.</span>
                )}
              </span>
            </label>
          </li>
        ))}
      </ul>

      {sendableIds.length === 0 ? (
        <p className="text-xs text-muted-foreground" data-testid="email-lease-attachments-none">
          Select at least one document to send.
        </p>
      ) : null}

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button
          type="button"
          variant="ghost"
          className="min-h-[44px]"
          data-testid="email-lease-attachments-cancel"
          disabled={isLoading}
          onClick={onClose}
        >
          Cancel
        </Button>
        <LoadingButton
          type="button"
          variant="primary"
          className="min-h-[44px]"
          data-testid="email-lease-attachments-send"
          isLoading={isLoading}
          loadingText="Sending..."
          disabled={sendableIds.length === 0}
          onClick={() => void handleSend()}
        >
          Send email
        </LoadingButton>
      </div>
    </ModalDialog>
  );
}
