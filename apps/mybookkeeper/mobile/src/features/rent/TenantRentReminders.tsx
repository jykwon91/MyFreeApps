import { useGetRentLedgerQuery } from "@mybookkeeper/api-client/store/rentLedgerApi";
import { useGetRentReminderOverviewQuery } from "@mybookkeeper/api-client/store/rentRemindersApi";
import { describePlan } from "@mybookkeeper/api-client/utils/rentReminderFormat";
import { Chip, LoadingButton, LoadingRegion, Skeleton, StaleDataBanner, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text } from "react-native";
import { REMINDER_MESSAGES } from "../../constants/rentReminders";
import { REMINDER_SETUP_MESSAGES } from "../../constants/rentReminderSetup";
import InquirySection from "../inquiries/InquirySection";
import { useCanWrite } from "../workspace/useCanWrite";
import RentReminderHistory from "./RentReminderHistory";
import RentReminderNext from "./RentReminderNext";
import RentReminderSheet from "./RentReminderSheet";
import TextSignupLink from "./TextSignupLink";

interface TenantRentRemindersProps {
  applicantId: string;
  name: string | null;
  /** The server stops reminders on this alone. A lease that ran out doesn't stop them. */
  hasEnded: boolean;
}

export default function TenantRentReminders({ applicantId, name, hasEnded }: TenantRentRemindersProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { currentData: overview, error, isFetching, refetch } = useGetRentReminderOverviewQuery(applicantId, { refetchOnFocus: true });
  const { currentData: ledger, isFetching: isLedgerFetching } = useGetRentLedgerQuery({ applicantId });
  const canWrite = useCanWrite();
  const [isEditing, setIsEditing] = useState(false);
  const mutedText = { fontSize: fontSize.sm, color: colors.mutedForeground };

  if (!overview && isFetching) {
    return (
      <InquirySection title={REMINDER_MESSAGES.section}>
        <LoadingRegion label={REMINDER_MESSAGES.loading} style={{ gap: spacing.sm }}>
          <Skeleton height={24} width="70%" />
          <Skeleton height={96} width="100%" />
          <Skeleton height={56} width="100%" />
          <Skeleton height={20} width="100%" />
          <Skeleton height={20} width="100%" />
        </LoadingRegion>
      </InquirySection>
    );
  }
  if (!overview) {
    return (
      <InquirySection title={REMINDER_MESSAGES.section}>
        <Text style={mutedText}>{REMINDER_MESSAGES.couldntLoad}</Text>
        <LoadingButton onPress={() => refetch()} variant="ghost">
          {REMINDER_MESSAGES.tryAgain}
        </LoadingButton>
      </InquirySection>
    );
  }

  const { plan } = overview;
  if (!plan) {
    if (hasEnded) {
      return (
        <InquirySection title={REMINDER_MESSAGES.section}>
          <Text style={mutedText}>{REMINDER_MESSAGES.tenancyEnded}</Text>
        </InquirySection>
      );
    }
    if (!ledger && isLedgerFetching) {
      return (
        <InquirySection title={REMINDER_MESSAGES.section}>
          <LoadingRegion label={REMINDER_MESSAGES.loading}>
            <Skeleton height={56} width="100%" />
          </LoadingRegion>
        </InquirySection>
      );
    }
    const needsSchedule = ledger?.schedules.length === 0;
    return (
      <InquirySection title={REMINDER_MESSAGES.section}>
        <StaleDataBanner isShown={Boolean(error)} variant="note" />
        <Text style={mutedText}>{needsSchedule ? REMINDER_MESSAGES.needsSchedule : REMINDER_MESSAGES.notSending}</Text>
        {canWrite ? (
          <LoadingButton onPress={() => setIsEditing(true)} variant="secondary">
            {REMINDER_SETUP_MESSAGES.setUp}
          </LoadingButton>
        ) : null}
        {isEditing ? <RentReminderSheet applicantId={applicantId} onClose={() => setIsEditing(false)} overview={overview} /> : null}
      </InquirySection>
    );
  }

  return (
    <InquirySection title={REMINDER_MESSAGES.section}>
      <StaleDataBanner isShown={Boolean(error)} variant="note" />
      <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{describePlan(plan)}</Text>
      {plan.is_active ? null : (
        <>
          <Chip label={REMINDER_MESSAGES.paused} />
          <Text style={mutedText}>{REMINDER_MESSAGES.pausedNote}</Text>
        </>
      )}
      {hasEnded ? <Text style={mutedText}>{REMINDER_MESSAGES.tenancyEnded}</Text> : null}
      {plan.sms_enabled && overview.sms.available && overview.sms.allowed ? (
        <TextSignupLink applicantId={applicantId} canWrite={canWrite} status={overview.text_signup} />
      ) : null}
      <RentReminderNext applicantId={applicantId} isStale={Boolean(error)} name={name} overview={overview} plan={plan} showSend={canWrite && !hasEnded} />
      <RentReminderHistory applicantId={applicantId} />
      {canWrite ? (
        <LoadingButton onPress={() => setIsEditing(true)} variant="secondary">
          {REMINDER_SETUP_MESSAGES.edit}
        </LoadingButton>
      ) : null}
      {isEditing ? <RentReminderSheet applicantId={applicantId} onClose={() => setIsEditing(false)} overview={overview} /> : null}
    </InquirySection>
  );
}
