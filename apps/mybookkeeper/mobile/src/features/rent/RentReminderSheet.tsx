import { MAX_SEND_DAYS_BEFORE, PAYMENT_INSTRUCTIONS_MAX_LENGTH } from "@mybookkeeper/api-client/constants/rentReminderDefaults";
import { WEEKDAY_NAMES } from "@mybookkeeper/api-client/constants/rentReminderLabels";
import { useCreateRentReminderPlanMutation, useUpdateRentReminderPlanMutation } from "@mybookkeeper/api-client/store/rentRemindersApi";
import type { RentReminderFormValues } from "@mybookkeeper/api-client/types/rent/rent-reminder-form-values";
import type { RentReminderFrequency } from "@mybookkeeper/api-client/types/rent/rent-reminder-frequency";
import type { RentReminderOverview } from "@mybookkeeper/api-client/types/rent/rent-reminder-overview";
import {
  amountOverrideProblem,
  canSaveReminder,
  hasReminderChannel,
  isDaysBeforeValid,
  isSendTimeValid,
  reminderFormValues,
  reminderPlanRequest,
  withFrequency,
} from "@mybookkeeper/api-client/utils/rentReminderForm";
import { isTextSwitchLocked, showsTextSwitch } from "@mybookkeeper/api-client/utils/rentReminderTextSwitch";
import { sendTimeLabel } from "@mybookkeeper/api-client/utils/rentReminderZone";
import { characterCount } from "@platform/core/utils/characterCount";
import { deviceDecimalSeparator, FIELD_PRESETS, FieldError, FormField, FormSheet, FormSheetCancelButton, LoadingButton, OptionRow, SegmentedControl, SwitchRow, useFieldChain, useTheme, useToast } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { daysHintBad, REMINDER_SETUP_MESSAGES } from "../../constants/rentReminderSetup";
import { useFormSubmit } from "../shell/useFormSubmit";
import TimeField from "../shell/TimeField";
import { reminderSetupFailure } from "./rentWriteFailure";
import { smsSwitchNote } from "./smsSwitchNote";

const FREQUENCY_SEGMENTS = [
  { value: "monthly", label: REMINDER_SETUP_MESSAGES.monthly },
  { value: "weekly", label: REMINDER_SETUP_MESSAGES.weekly },
] as const satisfies readonly { value: RentReminderFrequency; label: string }[];

interface RentReminderSheetProps {
  applicantId: string;
  overview: RentReminderOverview;
  onClose: () => void;
}

/** How the tenant pays, when to remind, where, and what to say. The plan is sent whole every time. */
export default function RentReminderSheet({ applicantId, overview, onClose }: RentReminderSheetProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { showToast } = useToast();
  const { plan, sms } = overview;
  const [createPlan] = useCreateRentReminderPlanMutation();
  const [updatePlan] = useUpdateRentReminderPlanMutation();
  const { isBusy, failure, submit } = useFormSubmit();
  const [decimalSeparator] = useState(deviceDecimalSeparator);
  const initial = reminderFormValues(plan, sms.available, decimalSeparator);
  const [values, setValues] = useState<RentReminderFormValues>(initial);
  const fields = useFieldChain(["daysBefore", "howToPay", "fixedAmount"]);

  const change = <K extends keyof RentReminderFormValues>(key: K, value: RentReminderFormValues[K]) => setValues((current) => ({ ...current, [key]: value }));
  const hasChannel = hasReminderChannel(values);
  const isDaysValid = isDaysBeforeValid(values.frequency, values.sendDaysBefore);
  const mutedText = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const hasChanges = (Object.keys(initial) as (keyof RentReminderFormValues)[]).some((key) => initial[key] !== values[key]);

  async function save(): Promise<void> {
    if (!canSaveReminder(values, decimalSeparator)) return;
    const body = { applicantId, ...reminderPlanRequest(values, decimalSeparator) };
    const landed = await submit(() => (plan ? updatePlan(body).unwrap() : createPlan(body).unwrap()), reminderSetupFailure);
    if (!landed) return;
    onClose();
    showToast(plan ? REMINDER_SETUP_MESSAGES.savedEdit : REMINDER_SETUP_MESSAGES.savedNew);
  }

  return (
    <FormSheet failure={failure} hasUnsavedChanges={hasChanges} isBusy={isBusy} isOpen onRequestClose={onClose} title={plan ? REMINDER_SETUP_MESSAGES.titleEdit : REMINDER_SETUP_MESSAGES.titleNew}>
      <Text style={mutedText}>{REMINDER_SETUP_MESSAGES.setUpIntro}</Text>

      <Text style={{ fontSize: fontSize.xs, fontWeight: "500", color: colors.foreground }}>{REMINDER_SETUP_MESSAGES.tenantPays}</Text>
      <SegmentedControl
        accessibilityLabel={REMINDER_SETUP_MESSAGES.tenantPays}
        onChange={(frequency) => {
          if (!isBusy) setValues((current) => withFrequency(current, frequency));
        }}
        segments={FREQUENCY_SEGMENTS}
        value={values.frequency}
      />
      <Text style={mutedText}>{values.frequency === "monthly" ? REMINDER_SETUP_MESSAGES.monthlyNote : REMINDER_SETUP_MESSAGES.weeklyNote}</Text>

      {values.frequency === "weekly" ? (
        <View accessibilityLabel={REMINDER_SETUP_MESSAGES.weekday} accessibilityRole="radiogroup" style={{ gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{REMINDER_SETUP_MESSAGES.weekday}</Text>
          {WEEKDAY_NAMES.map((name, index) => (
            <OptionRow
              isSelected={values.dueWeekday === index}
              key={name}
              label={name}
              onPress={() => {
                if (!isBusy) change("dueWeekday", index);
              }}
            />
          ))}
        </View>
      ) : null}

      <FormField
        {...FIELD_PRESETS.wholeNumber}
        {...fields.field("daysBefore")}
        editable={!isBusy}
        error={isDaysValid ? undefined : daysHintBad(MAX_SEND_DAYS_BEFORE[values.frequency])}
        hint={REMINDER_SETUP_MESSAGES.daysHintOk}
        label={REMINDER_SETUP_MESSAGES.daysBefore}
        onChangeText={(text) => change("sendDaysBefore", text)}
        required
        value={values.sendDaysBefore}
      />

      <TimeField error={isSendTimeValid(values.sendTime) ? undefined : REMINDER_SETUP_MESSAGES.timeHintBad} label={sendTimeLabel(values.timezone)} onChange={(time) => change("sendTime", time)} value={values.sendTime} />
      <Text style={mutedText}>{REMINDER_SETUP_MESSAGES.timeHintOk}</Text>

      <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{REMINDER_SETUP_MESSAGES.sendBy}</Text>
      <SwitchRow
        disabled={isBusy}
        label={REMINDER_SETUP_MESSAGES.email}
        note={overview.tenant_has_email ? undefined : REMINDER_SETUP_MESSAGES.noEmail}
        onValueChange={(on) => change("emailEnabled", on)}
        value={values.emailEnabled}
      />
      {showsTextSwitch(overview) ? (
        <SwitchRow
          disabled={isBusy || isTextSwitchLocked(sms, values.smsEnabled)}
          label={REMINDER_SETUP_MESSAGES.sms}
          note={smsSwitchNote(overview)}
          onValueChange={(on) => change("smsEnabled", on)}
          value={values.smsEnabled}
        />
      ) : null}
      <FieldError message={hasChannel ? undefined : REMINDER_SETUP_MESSAGES.needChannel} name={REMINDER_SETUP_MESSAGES.sendBy} />

      <FormField
        {...fields.target("howToPay")}
        editable={!isBusy}
        hint={REMINDER_SETUP_MESSAGES.howToPayHint}
        inputStyle={{ minHeight: 72 }}
        label={REMINDER_SETUP_MESSAGES.howToPay}
        counter={characterCount(values.paymentInstructions, PAYMENT_INSTRUCTIONS_MAX_LENGTH)}
        maxLength={PAYMENT_INSTRUCTIONS_MAX_LENGTH}
        multiline
        onChangeText={(text) => change("paymentInstructions", text)}
        placeholder={REMINDER_SETUP_MESSAGES.howToPayPlaceholder}
        value={values.paymentInstructions}
      />

      <FormField
        {...FIELD_PRESETS.decimal}
        {...fields.field("fixedAmount")}
        editable={!isBusy}
        error={amountOverrideProblem(values.amountOverride, decimalSeparator)}
        hint={REMINDER_SETUP_MESSAGES.fixedAmountHint}
        label={REMINDER_SETUP_MESSAGES.fixedAmount}
        onChangeText={(text) => change("amountOverride", text)}
        value={values.amountOverride}
      />

      {plan ? <SwitchRow disabled={isBusy} label={REMINDER_SETUP_MESSAGES.remindersOn} note={REMINDER_SETUP_MESSAGES.remindersOnNote} onValueChange={(on) => change("isActive", on)} value={values.isActive} /> : null}

      <LoadingButton disabled={!canSaveReminder(values, decimalSeparator)} isLoading={isBusy} loadingText={REMINDER_SETUP_MESSAGES.saving} onPress={() => void save()}>
        {plan ? REMINDER_SETUP_MESSAGES.saveEdit : REMINDER_SETUP_MESSAGES.saveNew}
      </LoadingButton>
      <FormSheetCancelButton>
        {REMINDER_SETUP_MESSAGES.cancel}
      </FormSheetCancelButton>
    </FormSheet>
  );
}
