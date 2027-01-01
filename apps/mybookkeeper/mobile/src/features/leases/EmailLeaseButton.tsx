import { useGetApplicantByIdQuery } from "@mybookkeeper/api-client/store/applicantsApi";
import type { SignedLeaseAttachment } from "@mybookkeeper/api-client/types/lease/signed-lease-attachment";
import { LoadingButton, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text } from "react-native";
import { emailLeaseLabel, LEASE_MESSAGES, noEmailForLease } from "../../constants/leases";
import EmailLeaseSheet from "./EmailLeaseSheet";

interface EmailLeaseButtonProps {
  leaseId: string;
  applicantId: string;
  tenantName: string | null;
  /** The files the tenant email can carry. */
  files: readonly SignedLeaseAttachment[];
}

/** Opens the list of files to send. The email only goes out from its Send button, so a tap here sends nothing. */
export default function EmailLeaseButton({ leaseId, applicantId, tenantName, files }: EmailLeaseButtonProps) {
  const { colors, fontSize } = useTheme();
  const { currentData: applicant } = useGetApplicantByIdQuery(applicantId);
  const [isChoosing, setIsChoosing] = useState(false);

  if (applicant?.has_contact_email === false) {
    return <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{noEmailForLease(tenantName)}</Text>;
  }
  return (
    <>
      <LoadingButton accessibilityHint={LEASE_MESSAGES.emailSheetHint} onPress={() => setIsChoosing(true)} variant="secondary">
        {emailLeaseLabel(tenantName)}
      </LoadingButton>
      {isChoosing ? <EmailLeaseSheet applicantId={applicantId} files={files} leaseId={leaseId} onClose={() => setIsChoosing(false)} tenantName={tenantName} /> : null}
    </>
  );
}
