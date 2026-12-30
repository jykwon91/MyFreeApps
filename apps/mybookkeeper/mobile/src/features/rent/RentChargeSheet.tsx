import { RENT_CHARGE_TYPE_LABEL, RENT_MANUAL_CHARGE_TYPES } from "@mybookkeeper/api-client/constants/rentLabels";
import { useCreateRentChargeMutation } from "@mybookkeeper/api-client/store/rentLedgerApi";
import type { RentChargeType } from "@mybookkeeper/api-client/types/rent/rent-charge-type";
import { normalizeMoneyText } from "@mybookkeeper/api-client/utils/normalizeMoneyText";
import { characterCount } from "@platform/core/utils/characterCount";
import { deviceDecimalSeparator, FIELD_PRESETS, FormField, FormSheet, FormSheetCancelButton, LoadingButton, OptionRow, useFieldChain, useTheme, useToast } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { RENT_DESCRIPTION_MAX_LENGTH, RENT_MANAGE_MESSAGES } from "../../constants/rentManage";
import OptionalDateField from "../shell/OptionalDateField";
import { useFormSubmit } from "../shell/useFormSubmit";
import { rentAmountProblem } from "./rentAmountProblem";
import { rentWriteFailure } from "./rentWriteFailure";

/** A one-off charge (late fee, utilities, deposit). It settles from the same payments as rent, oldest due date first. */
export default function RentChargeSheet({ applicantId, onClose }: { applicantId: string; onClose: () => void }) {
  const { colors, spacing, fontSize } = useTheme();
  const { showToast } = useToast();
  const [createCharge] = useCreateRentChargeMutation();
  const { isBusy, failure, submit } = useFormSubmit();
  const [decimalSeparator] = useState(deviceDecimalSeparator);
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [kind, setKind] = useState<RentChargeType>("late_fee");
  const [description, setDescription] = useState("");
  const fields = useFieldChain(["amount", "description"]);
  const amountProblem = rentAmountProblem(amount, decimalSeparator);
  const sentAmount = normalizeMoneyText(amount, decimalSeparator);
  const canSave = dueDate !== null && amount !== "" && amountProblem === undefined;
  const hasChanges = amount !== "" || dueDate !== null || description !== "" || kind !== "late_fee";

  async function save(): Promise<void> {
    if (!dueDate || !canSave || !sentAmount) return;
    const landed = await submit(
      () => createCharge({ applicant_id: applicantId, amount: sentAmount, due_date: dueDate, charge_type: kind, description: description.trim() || null }).unwrap(),
      (error) => rentWriteFailure(error, "charge"),
    );
    if (!landed) return;
    onClose();
    showToast(RENT_MANAGE_MESSAGES.chargeAdded);
  }

  return (
    <FormSheet failure={failure} hasUnsavedChanges={hasChanges} isBusy={isBusy} isOpen onRequestClose={onClose} title={RENT_MANAGE_MESSAGES.chargeTitle}>
      <FormField {...FIELD_PRESETS.decimal} {...fields.field("amount")} editable={!isBusy} error={amountProblem} label={RENT_MANAGE_MESSAGES.chargeAmount} onChangeText={setAmount} required value={amount} />
      <OptionalDateField label={RENT_MANAGE_MESSAGES.chargeDue} onChange={setDueDate} required startsAt={new Date()} value={dueDate} />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{RENT_MANAGE_MESSAGES.chargeDueHint}</Text>

      <View accessibilityLabel={RENT_MANAGE_MESSAGES.chargeKind} accessibilityRole="radiogroup" style={{ gap: spacing.xs }}>
        <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{RENT_MANAGE_MESSAGES.chargeKind}</Text>
        {RENT_MANUAL_CHARGE_TYPES.map((choice) => (
          <OptionRow
            isSelected={kind === choice}
            key={choice}
            label={RENT_CHARGE_TYPE_LABEL[choice]}
            onPress={() => {
              if (!isBusy) setKind(choice);
            }}
          />
        ))}
      </View>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{RENT_MANAGE_MESSAGES.chargeKindHint}</Text>

      <FormField
        {...fields.field("description")}
        editable={!isBusy}
        hint={RENT_MANAGE_MESSAGES.chargeDescriptionHint}
        label={RENT_MANAGE_MESSAGES.chargeDescription}
        counter={characterCount(description, RENT_DESCRIPTION_MAX_LENGTH)}
        maxLength={RENT_DESCRIPTION_MAX_LENGTH}
        onChangeText={setDescription}
        value={description}
      />

      <LoadingButton disabled={!canSave} isLoading={isBusy} loadingText={RENT_MANAGE_MESSAGES.adding} onPress={() => void save()}>
        {RENT_MANAGE_MESSAGES.addCharge}
      </LoadingButton>
      <FormSheetCancelButton>
        {RENT_MANAGE_MESSAGES.cancel}
      </FormSheetCancelButton>
    </FormSheet>
  );
}
