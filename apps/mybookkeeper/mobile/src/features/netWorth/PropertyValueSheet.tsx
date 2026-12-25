import { NET_WORTH_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/netWorthMessages";
import { useSetPropertyEstimatedValueMutation } from "@mybookkeeper/api-client/store/netWorthApi";
import type { NetWorthLine } from "@mybookkeeper/api-client/types/net-worth/net-worth-line";
import { centsToMoneyText } from "@mybookkeeper/api-client/utils/centsToMoneyText";
import { moneyTextToCents } from "@mybookkeeper/api-client/utils/moneyTextToCents";
import { rejectedWriteDetail } from "@mybookkeeper/api-client/utils/rejectedWriteDetail";
import { deviceDecimalSeparator, FIELD_PRESETS, FormField, FormSheet, FormSheetCancelButton, LoadingButton, useToast } from "@platform/mobile";
import { useState } from "react";
import { NET_WORTH_SCREEN_MESSAGES as MESSAGES } from "../../constants/netWorth";
import { useFormSubmit } from "../shell/useFormSubmit";
import { propertyValueProblem } from "./propertyValueProblem";

type ValueWrite = "save" | "remove";

interface PropertyValueSheetProps {
  line: NetWorthLine;
  onClose: () => void;
}

/** What a property is worth, typed by the person; saving dates it today. Never prefilled from the purchase price. */
export default function PropertyValueSheet({ line, onClose }: PropertyValueSheetProps) {
  const { showToast } = useToast();
  const [setValue] = useSetPropertyEstimatedValueMutation();
  const { isBusy, failure, submit } = useFormSubmit();
  const [decimalSeparator] = useState(deviceDecimalSeparator);
  const [initial] = useState(() => centsToMoneyText(line.amount_cents, decimalSeparator));
  const [text, setText] = useState(initial);
  const [pending, setPending] = useState<ValueWrite | null>(null);
  const problem = propertyValueProblem(text, decimalSeparator);

  async function write(cents: number | null, action: ValueWrite): Promise<void> {
    if (isBusy) return;
    setPending(action);
    const landed = await submit(
      () => setValue({ propertyId: line.id, data: { estimated_value_cents: cents } }).unwrap(),
      (error) => rejectedWriteDetail(error, MSG.valueSaveFailed),
    );
    setPending(null);
    if (!landed) return;
    onClose();
    showToast(action === "remove" ? MESSAGES.valueRemovedFor(line.name) : MESSAGES.valueSavedFor(line.name));
  }

  function save(): void {
    const cents = moneyTextToCents(text, decimalSeparator);
    if (problem !== undefined || cents === null || cents === undefined) return;
    void write(cents, "save");
  }

  return (
    <FormSheet failure={failure} hasUnsavedChanges={text !== initial} isBusy={isBusy} isOpen onRequestClose={onClose} title={line.name}>
      <FormField
        {...FIELD_PRESETS.decimal}
        editable={!isBusy}
        error={problem}
        hint={MSG.valueHint}
        label={MSG.valueLabel(line.name)}
        onChangeText={setText}
        returnKeyType="done"
        value={text}
      />
      <LoadingButton disabled={text === "" || problem !== undefined || isBusy} isLoading={pending === "save"} loadingText={MSG.saving} onPress={save}>
        {MSG.save}
      </LoadingButton>
      {line.amount_cents !== null ? (
        <LoadingButton disabled={isBusy} isLoading={pending === "remove"} loadingText={MESSAGES.removing} onPress={() => void write(null, "remove")} variant="destructive">
          {MSG.removeValue}
        </LoadingButton>
      ) : null}
      <FormSheetCancelButton>{MSG.cancel}</FormSheetCancelButton>
    </FormSheet>
  );
}
