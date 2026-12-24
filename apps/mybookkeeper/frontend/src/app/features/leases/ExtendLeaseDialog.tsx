import { DEMO_EXTEND_REFUSED } from "@mybookkeeper/api-client/constants/demoRefusal";
import { leaseExtendEmailTooMany } from "@mybookkeeper/api-client/constants/leaseEmailLimits";
import { isDemoRefusal } from "@mybookkeeper/api-client/utils/isDemoRefusal";
import { leaseEmailRateLimit } from "@mybookkeeper/api-client/utils/leaseEmailRateLimit";
import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Button, FieldFeedback, fieldFeedbackAria, LoadingButton, ModalDialog, showError, showSuccess } from "@platform/ui";
import { useExtendSignedLeaseMutation } from "@mybookkeeper/api-client/store/signedLeasesApi";

const NOTES_MAX_LENGTH = 2000;

export interface ExtendLeaseDialogProps {
  leaseId: string;
  currentEndsOn: string;
  tenantHasEmail: boolean;
  onTenantEmailMissing: () => void;
  onClose: () => void;
}

interface ConflictDetail {
  code:
    | "INVALID_STATUS_FOR_EXTENSION"
    | "MISSING_CURRENT_END_DATE"
    | "NEW_END_DATE_NOT_AFTER_CURRENT";
  message: string;
}

function extractConflictDetail(err: unknown): ConflictDetail | null {
  if (!err || typeof err !== "object") return null;
  const e = err as { status?: number; data?: { detail?: unknown } };
  if (e.status !== 409) return null;
  const detail = e.data?.detail;
  if (!detail || typeof detail !== "object") return null;
  const code = (detail as { code?: unknown }).code;
  if (
    code === "INVALID_STATUS_FOR_EXTENSION"
    || code === "MISSING_CURRENT_END_DATE"
    || code === "NEW_END_DATE_NOT_AFTER_CURRENT"
  ) {
    return detail as ConflictDetail;
  }
  return null;
}

function isMissingTenantEmail(err: unknown): boolean {
  const e = err as { status?: number; data?: { detail?: unknown } } | null;
  return e?.status === 422 && e.data?.detail === "applicant_email_missing";
}

function describeConflict(detail: ConflictDetail): string {
  switch (detail.code) {
    case "INVALID_STATUS_FOR_EXTENSION":
      return "Only signed or active leases can be extended.";
    case "MISSING_CURRENT_END_DATE":
      return "This lease has no current end date — fill in the original term before extending.";
    case "NEW_END_DATE_NOT_AFTER_CURRENT":
      return "The new end date must be after the current end date.";
  }
}

/**
 * Inline dialog to extend a signed or active lease's end date.
 *
 * Posts ``POST /signed-leases/{id}/extend`` with the new end date, optional
 * notes, and an opt-in to email the tenant after commit. The backend renders
 * the addendum PDF, attaches it, and updates ``ends_on`` atomically.
 */
export default function ExtendLeaseDialog({
  leaseId,
  currentEndsOn,
  tenantHasEmail,
  onTenantEmailMissing,
  onClose,
}: ExtendLeaseDialogProps) {
  const [newEndsOn, setNewEndsOn] = useState("");
  const [notes, setNotes] = useState("");
  const [emailTenant, setEmailTenant] = useState(false);
  const [extendLease, { isLoading }] = useExtendSignedLeaseMutation();

  const isValid =
    newEndsOn !== ""
    && newEndsOn > currentEndsOn
    && notes.length <= NOTES_MAX_LENGTH;
  const newEndFeedback = {
    id: "extend-lease-new-end",
    error: newEndsOn !== "" && newEndsOn <= currentEndsOn ? `New end date must be after ${currentEndsOn}.` : undefined,
    testId: "extend-lease-new-end-error",
  };

  async function handleConfirm() {
    if (!isValid) return;
    try {
      await extendLease({
        leaseId,
        data: {
          new_ends_on: newEndsOn,
          notes: notes.trim() || undefined,
          email_tenant: emailTenant,
        },
      }).unwrap();
      showSuccess(
        emailTenant
          ? "Lease extended. I'll email the tenant shortly."
          : "Lease extended.",
      );
      onClose();
    } catch (err) {
      const conflict = extractConflictDetail(err);
      if (conflict) {
        showError(describeConflict(conflict));
        return;
      }
      const limit = leaseEmailRateLimit(err);
      if (limit) {
        showError(leaseExtendEmailTooMany(limit.retryAfterSeconds));
        return;
      }
      if (isMissingTenantEmail(err)) {
        setEmailTenant(false);
        onTenantEmailMissing();
        showError("This tenant has no email on file. Nothing was changed.");
        return;
      }
      showError(isDemoRefusal(err) ? DEMO_EXTEND_REFUSED : "Couldn't extend the lease. Please try again.");
    }
  }

  return (
    <ModalDialog
      testId="extend-lease-dialog"
      onClose={onClose}
      hasDescription
      panelClassName="bg-card rounded-lg shadow-lg p-6 w-full max-w-md space-y-4"
    >
      <div className="space-y-1">
        <Dialog.Title className="text-base font-semibold">Extend lease</Dialog.Title>
        <Dialog.Description className="text-sm text-muted-foreground">
          Current end date:{" "}
          <span className="font-medium text-foreground">{currentEndsOn}</span>.
          I'll auto-render an extension addendum PDF and attach it to the lease.
        </Dialog.Description>
      </div>

      <div className="space-y-1">
        <label
          htmlFor="extend-lease-new-end"
          className="block text-sm font-medium"
        >
          New end date
        </label>
        <input
          id="extend-lease-new-end"
          type="date"
          data-testid="extend-lease-new-end"
          value={newEndsOn}
          min={currentEndsOn}
          onChange={(e) => setNewEndsOn(e.target.value)}
          className="w-full px-3 py-2 text-sm border rounded-md min-h-[44px]"
          {...fieldFeedbackAria(newEndFeedback)}
        />
        <FieldFeedback {...newEndFeedback} />
      </div>

      <div className="space-y-1">
        <label
          htmlFor="extend-lease-notes"
          className="block text-sm font-medium"
        >
          Notes{" "}
          <span className="text-muted-foreground font-normal">(optional)</span>
        </label>
        <textarea
          id="extend-lease-notes"
          data-testid="extend-lease-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={NOTES_MAX_LENGTH}
          rows={3}
          placeholder="e.g. Tenant requested 6-month extension at current rent"
          className="w-full px-3 py-2 text-sm border rounded-md resize-none"
        />
        <p className="text-right text-xs text-muted-foreground">
          {notes.length}/{NOTES_MAX_LENGTH}
        </p>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          data-testid="extend-lease-email-tenant"
          checked={emailTenant}
          disabled={!tenantHasEmail}
          onChange={(e) => setEmailTenant(e.target.checked)}
          className="h-4 w-4"
        />
        <span>Email the tenant the rendered addendum</span>
      </label>
      {tenantHasEmail ? null : (
        <p className="text-xs text-muted-foreground" data-testid="extend-lease-no-email">
          The applicant has no email on file. Add one in the Sensitive section of the applicant page first.
        </p>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-testid="extend-lease-cancel"
          onClick={onClose}
        >
          Cancel
        </Button>
        <LoadingButton
          type="button"
          variant="primary"
          size="sm"
          data-testid="extend-lease-confirm"
          isLoading={isLoading}
          loadingText="Extending..."
          disabled={!isValid}
          onClick={() => void handleConfirm()}
        >
          Extend lease
        </LoadingButton>
      </div>
    </ModalDialog>
  );
}
