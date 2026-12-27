import { useUpdateSignedLeaseMutation } from "@mybookkeeper/api-client/store/signedLeasesApi";
import { formatLongDate } from "@mybookkeeper/api-client/utils/inquiryDateFormat";
import { askChoice, Banner, LoadingButton, useToast } from "@platform/mobile";
import { useState } from "react";
import { LEASE_START_FAILURE, LEASE_START_MESSAGES as MESSAGES } from "../../constants/leaseStart";
import { runWrite } from "../../lib/runWrite";
import { useWrite } from "../../lib/useWrite";
import InquirySection from "../inquiries/InquirySection";
import OptionalDateField from "../shell/OptionalDateField";

interface LeaseStartCardProps {
  leaseId: string;
  canWrite: boolean;
}

/**
 * Shown only for a lease with no start date (an older import): says what that means and lets the owner or an admin
 * fill it in, once. The server refuses to change a start that is set, so this never edits one. Keyed by the lease.
 */
export default function LeaseStartCard({ leaseId, canWrite }: LeaseStartCardProps) {
  const { showToast } = useToast();
  const write = useWrite();
  const [updateLease] = useUpdateSignedLeaseMutation();
  const [startsOn, setStartsOn] = useState<string | null>(null);

  function save(): Promise<boolean> {
    return runWrite(write, showToast, LEASE_START_FAILURE, () => updateLease({ leaseId, data: { starts_on: startsOn ?? undefined } }).unwrap(), {
      success: () => MESSAGES.saved,
    });
  }

  /** The server refuses to change a start once it is set, so the date is named and confirmed first. */
  function confirm(): void {
    if (startsOn === null) return;
    askChoice(MESSAGES.confirmTitle, MESSAGES.confirmBody(formatLongDate(startsOn)), [
      { text: MESSAGES.confirmCancel, style: "cancel" },
      { text: MESSAGES.confirmSet, onPress: () => void save() },
    ]);
  }

  return (
    <InquirySection title={MESSAGES.cardTitle}>
      <Banner message={canWrite ? MESSAGES.missingWarning : MESSAGES.missingWarningViewer} tone="warning" />
      {canWrite ? (
        <>
          <OptionalDateField disabled={write.isBusy} label={MESSAGES.label} onChange={setStartsOn} required startsAt={new Date()} value={startsOn} />
          <LoadingButton disabled={startsOn === null} isLoading={write.isBusy} loadingText={MESSAGES.saving} onPress={confirm}>
            {MESSAGES.save}
          </LoadingButton>
        </>
      ) : null}
    </InquirySection>
  );
}
