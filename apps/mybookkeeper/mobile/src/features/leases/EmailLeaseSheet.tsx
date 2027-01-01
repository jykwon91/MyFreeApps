import { useGetApplicantByIdQuery } from "@mybookkeeper/api-client/store/applicantsApi";
import { useEmailSignedLeaseToTenantMutation } from "@mybookkeeper/api-client/store/signedLeasesApi";
import type { SignedLeaseAttachment } from "@mybookkeeper/api-client/types/lease/signed-lease-attachment";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { Banner, KeyboardAwareScroll, LoadingButton, SheetModal, useTheme, useToast } from "@platform/mobile";
import { httpStatus } from "@mybookkeeper/api-client/utils/httpStatus";
import { useState } from "react";
import { Text } from "react-native";
import { emailingLease, LEASE_MESSAGES } from "../../constants/leases";
import EmailFileRow from "./EmailFileRow";
import { isMissingTenantEmail } from "./extendLeaseFailure";
import { emailLeaseFailure } from "./emailLeaseFailure";
import { initialEmailSelection, pickedFileIds, toggledSelection } from "./leaseEmailSelection";

interface EmailLeaseSheetProps {
  leaseId: string;
  applicantId: string;
  tenantName: string | null;
  /** The files the tenant email can carry. */
  files: readonly SignedLeaseAttachment[];
  onClose: () => void;
}

/**
 * Pick which of the lease's files go in the tenant email. Every file that can be sent starts picked, and at least
 * one has to stay picked. The sheet stays open when the send fails, so it can be tried again.
 */
export default function EmailLeaseSheet({ leaseId, applicantId, tenantName, files, onClose }: EmailLeaseSheetProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { showToast } = useToast();
  const [emailLease] = useEmailSignedLeaseToTenantMutation();
  const { refetch: refetchApplicant } = useGetApplicantByIdQuery(applicantId);
  const [selected, setSelected] = useState(() => initialEmailSelection(files));
  const [isBusy, setIsBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const ids = pickedFileIds(files, selected);

  async function send(): Promise<void> {
    if (ids.length === 0) return;
    setIsBusy(true);
    setFailure(null);
    try {
      await emailLease({ leaseId, attachmentIds: ids }).unwrap();
      onClose();
      showToast(emailingLease(tenantName));
    } catch (error) {
      if (isCancelledRequest(error)) return;
      const message = emailLeaseFailure(error, tenantName);
      if (isMissingTenantEmail(error) || httpStatus(error) === undefined) {
        // A toast shows behind a sheet, so these say it on the screen underneath. With no answer the email may have gone:
        // the failed send invalidates the lease, so "Last email started" shows beneath and nobody taps Send again.
        if (isMissingTenantEmail(error)) void refetchApplicant();
        onClose();
        showToast(message, "error");
      } else {
        setFailure(message);
      }
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <SheetModal isOpen onRequestClose={() => (isBusy ? undefined : onClose())}>
      <KeyboardAwareScroll contentContainerStyle={{ gap: spacing.md, padding: spacing.lg }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          {LEASE_MESSAGES.emailSheetTitle}
        </Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{`${LEASE_MESSAGES.emailSheetIntro} ${LEASE_MESSAGES.emailCantUnsend}`}</Text>
        {failure ? <Banner message={failure} /> : null}
        {files.map((file) => (
          <EmailFileRow file={file} isChecked={selected.has(file.id)} isDisabled={isBusy} key={file.id} onPress={() => setSelected((current) => toggledSelection(current, file.id))} />
        ))}
        {ids.length === 0 ? <Banner message={LEASE_MESSAGES.emailNoneSelected} tone="info" /> : null}
        <LoadingButton disabled={ids.length === 0} isLoading={isBusy} loadingText={LEASE_MESSAGES.emailing} onPress={send}>
          {LEASE_MESSAGES.sendEmail}
        </LoadingButton>
        <LoadingButton disabled={isBusy} onPress={onClose} variant="ghost">
          {LEASE_MESSAGES.cancel}
        </LoadingButton>
      </KeyboardAwareScroll>
    </SheetModal>
  );
}
