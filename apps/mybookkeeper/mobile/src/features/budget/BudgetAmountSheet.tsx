import { BUDGET_AMOUNT_MAX_CENTS } from "@mybookkeeper/api-client/constants/budget";
import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import { useSetCategoryBudgetMutation } from "@mybookkeeper/api-client/store/budgetApi";
import type { BudgetLine } from "@mybookkeeper/api-client/types/budget/budget-line";
import { centsToFixedMoneyText } from "@mybookkeeper/api-client/utils/centsToFixedMoneyText";
import { formatMonthLong } from "@mybookkeeper/api-client/utils/monthText";
import { moneyInputError } from "@mybookkeeper/api-client/utils/moneyInputError";
import { moneyTextToCents } from "@mybookkeeper/api-client/utils/moneyTextToCents";
import { deviceDecimalSeparator, FIELD_PRESETS, FormField, FormSheet, FormSheetCancelButton, LoadingButton, useFieldChain, useToast } from "@platform/mobile";
import { useRef, useState } from "react";
import { BUDGET_SCREEN_MESSAGES as MESSAGES } from "../../constants/budget";
import { useFormSubmit } from "../shell/useFormSubmit";
import { budgetWriteFailure } from "./budgetWriteFailure";

type BudgetWrite = "save" | "remove";

interface BudgetAmountSheetProps {
  line: BudgetLine;
  /** "YYYY-MM" on screen: the budget holds from this month onward. */
  month: string;
  onClose: () => void;
}

/** A category's monthly budget, typed in the keypad's own decimal mark. Saved as it stands from the month on screen; it can be removed too. */
export default function BudgetAmountSheet({ line, month, onClose }: BudgetAmountSheetProps) {
  const { showToast } = useToast();
  const [setBudget] = useSetCategoryBudgetMutation();
  const { isBusy, failure, submit } = useFormSubmit();
  const [pending, setPending] = useState<BudgetWrite | null>(null);
  // Two taps in one frame get past a disabled button; the second must not reset `pending` while the first is still on its way.
  const isWriting = useRef(false);
  // The keypad's mark is read once, so a prefill and what is read back from it always use the same one.
  const [decimalSeparator] = useState(deviceDecimalSeparator);
  const [opened] = useState(() => (line.budget_cents === null ? "" : centsToFixedMoneyText(line.budget_cents, decimalSeparator)));
  const [text, setText] = useState(opened);

  const cents = moneyTextToCents(text, decimalSeparator);
  // Nothing is said about an empty box until something is typed; Save just waits.
  const problem = text.trim() === "" ? undefined : (moneyInputError(text, decimalSeparator) ?? (typeof cents === "number" && cents > BUDGET_AMOUNT_MAX_CENTS ? MESSAGES.amountTooHigh : undefined));
  const canSave = !isBusy && problem === undefined && typeof cents === "number" && cents !== line.budget_cents;

  async function write(amountCents: number | null, action: BudgetWrite): Promise<void> {
    if (isWriting.current) return;
    isWriting.current = true;
    setPending(action);
    const landed = await submit(() => setBudget({ categoryId: line.spending_category_id, data: { effective_month: month, amount_cents: amountCents } }).unwrap(), budgetWriteFailure);
    isWriting.current = false;
    setPending(null);
    if (!landed) return;
    onClose();
    showToast(amountCents === null ? MSG.removed : MSG.saved);
  }

  async function save(): Promise<void> {
    if (canSave && typeof cents === "number") await write(cents, "save");
  }

  const fields = useFieldChain(["amount"], { onLast: save, isLastBlocked: !canSave });

  return (
    <FormSheet failure={failure} hasUnsavedChanges={text !== opened} isBusy={isBusy} isOpen onRequestClose={onClose} title={MESSAGES.sheetTitle}>
      <FormField
        {...FIELD_PRESETS.decimal}
        {...fields.field("amount")}
        autoFocus
        editable={!isBusy}
        error={problem}
        hint={MSG.appliesFrom(formatMonthLong(month))}
        label={MSG.amountLabel(line.name)}
        onChangeText={setText}
        value={text}
      />
      <LoadingButton disabled={!canSave} isLoading={pending === "save"} loadingText={MSG.saving} onPress={() => void save()}>
        {MSG.save}
      </LoadingButton>
      {line.budget_cents === null ? null : (
        <LoadingButton disabled={isBusy} isLoading={pending === "remove"} loadingText={MSG.saving} onPress={() => void write(null, "remove")} variant="secondary">
          {MSG.removeBudget}
        </LoadingButton>
      )}
      <FormSheetCancelButton>{MSG.cancel}</FormSheetCancelButton>
    </FormSheet>
  );
}
