import { HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import { holdingsApi, useCreateHoldingMutation, useDeleteHoldingMutation, useUpdateHoldingMutation } from "@mybookkeeper/api-client/store/holdingsApi";
import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import type { Holding } from "@mybookkeeper/api-client/types/investments/holding";
import type { HoldingFormValues } from "@mybookkeeper/api-client/types/investments/holding-form-values";
import { emptyHoldingForm, holdingFormProblems, holdingToFormValues, toHoldingCreateRequest, toHoldingUpdateRequest } from "@mybookkeeper/api-client/utils/holdingForm";
import { isNotFound } from "@platform/core/utils/isNotFound";
import { deviceDecimalSeparator, FormSheet, FormSheetCancelButton, LoadingButton, useFieldChain, useToast } from "@platform/mobile";
import { useState } from "react";
import { Alert } from "react-native";
import { useDispatch } from "react-redux";
import { INVESTMENTS_SCREEN_MESSAGES as MESSAGES } from "../../constants/investments";
import type { HoldingFieldKey } from "../../types/HoldingFieldKey";
import type { AppDispatch } from "../../lib/store";
import { useFormSubmit } from "../shell/useFormSubmit";
import HoldingFormFields from "./HoldingFormFields";
import { holdingRemovalFailure, holdingWriteFailure } from "./holdingWriteFailure";
import { visibleHoldingProblems } from "./visibleHoldingProblems";

/** What a removal refreshes: the list, and the account balances and net worth that add up its holdings. */
const HOLDING_WRITE_TAGS = [{ type: "Holding", id: "LIST" }, { type: "FinancialAccount", id: "LIST" }, "NetWorth"] as const;

interface HoldingSheetProps {
  /** The holding being edited; none adds one. */
  holding: Holding | null;
  /** The hand-kept accounts a holding can be added to. */
  accounts: readonly FinancialAccount[];
  /** Picked when the screen is narrowed to one of these accounts, or there is only one. */
  defaultAccountId: string | null;
  onClose: () => void;
}

/** Adds a holding by hand, or edits or removes one, with the website's fields, rules and requests. Numbers are typed and read in the keypad's own decimal mark. Problems, removals that fail included, show here, since a toast would sit under the sheet. */
export default function HoldingSheet({ holding, accounts, defaultAccountId, onClose }: HoldingSheetProps) {
  const { showToast } = useToast();
  const [createHolding] = useCreateHoldingMutation();
  const [updateHolding] = useUpdateHoldingMutation();
  const [deleteHolding] = useDeleteHoldingMutation();
  const dispatch = useDispatch<AppDispatch>();
  const { isBusy, failure, submit } = useFormSubmit();
  const [pending, setPending] = useState<"save" | "remove" | null>(null);
  // The keypad's mark is read once, so a prefill and what is read back from it always use the same one.
  const [decimalSeparator] = useState(deviceDecimalSeparator);
  const [opened] = useState<HoldingFormValues>(() => (holding ? holdingToFormValues(holding, decimalSeparator) : emptyHoldingForm(defaultAccountId ?? "")));
  const [values, setValues] = useState(opened);
  // What the person has typed in, so a problem is said only about that.
  const [touched, setTouched] = useState<ReadonlySet<keyof HoldingFormValues>>(new Set());

  const problems = holdingFormProblems(values, decimalSeparator);
  const update = holding ? toHoldingUpdateRequest(opened, values, decimalSeparator) : null;
  const hasProblems = Object.keys(problems).length > 0;
  const hasChange = update === null || Object.keys(update).length > 0;
  const canSave = !isBusy && !hasProblems && hasChange;

  function change<K extends keyof HoldingFormValues>(field: K, value: HoldingFormValues[K]): void {
    setValues((current) => ({ ...current, [field]: value }));
    setTouched((current) => new Set(current).add(field));
  }

  async function save(): Promise<void> {
    if (!canSave) return;
    setPending("save");
    const landed = await submit(
      () => (holding && update ? updateHolding({ holdingId: holding.id, data: update }).unwrap() : createHolding(toHoldingCreateRequest(values, decimalSeparator)).unwrap()),
      (error) => holdingWriteFailure(error, holding ? "change" : "add"),
    );
    setPending(null);
    if (!landed) return;
    onClose();
    showToast(holding ? MSG.saved : MSG.added);
  }

  /** A holding already gone is what was asked for, but the list on screen still has it, so it is reloaded. */
  async function remove(removable: Holding): Promise<void> {
    if (isBusy) return;
    let wasGone = false;
    setPending("remove");
    const landed = await submit(
      async () => {
        try {
          await deleteHolding(removable.id).unwrap();
        } catch (error) {
          if (!isNotFound(error)) throw error;
          wasGone = true;
          dispatch(holdingsApi.util.invalidateTags([...HOLDING_WRITE_TAGS]));
        }
      },
      holdingRemovalFailure,
    );
    setPending(null);
    if (!landed) return;
    onClose();
    showToast(wasGone ? MESSAGES.removeGone : MSG.removed);
  }

  function confirmRemove(removable: Holding): void {
    Alert.alert(MSG.removeTitle, MSG.removeDescription, [
      { text: MESSAGES.removeKeep, style: "cancel" },
      { text: MSG.remove, style: "destructive", onPress: () => void remove(removable) },
    ]);
  }

  const chain = useFieldChain<HoldingFieldKey>(["ticker", "name", "quantity", "price", "costBasis"], { onLast: () => void save(), isLastBlocked: !canSave });
  const hasUnsavedChanges = JSON.stringify(values) !== JSON.stringify(opened);

  return (
    <FormSheet failure={failure} hasUnsavedChanges={hasUnsavedChanges} isBusy={isBusy} isOpen onRequestClose={onClose} title={holding ? MSG.editTitle : MSG.addTitle}>
      <HoldingFormFields accounts={holding ? undefined : accounts} chain={chain} decimalSeparator={decimalSeparator} isDisabled={isBusy} onChange={change} problems={visibleHoldingProblems(problems, touched)} values={values} />
      <LoadingButton disabled={!canSave} isLoading={pending === "save"} loadingText={MSG.saving} onPress={() => void save()}>
        {holding ? MSG.saveChanges : MSG.save}
      </LoadingButton>
      {holding ? (
        <LoadingButton disabled={isBusy} isLoading={pending === "remove"} loadingText={MESSAGES.removing} onPress={() => confirmRemove(holding)} variant="destructive">
          {MESSAGES.removeHolding}
        </LoadingButton>
      ) : null}
      <FormSheetCancelButton>{MESSAGES.cancel}</FormSheetCancelButton>
    </FormSheet>
  );
}
