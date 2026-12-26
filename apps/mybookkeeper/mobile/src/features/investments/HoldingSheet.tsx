import { HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import { holdingsApi, useCreateHoldingMutation, useDeleteHoldingMutation, useUpdateHoldingMutation } from "@mybookkeeper/api-client/store/holdingsApi";
import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import type { Holding } from "@mybookkeeper/api-client/types/investments/holding";
import type { HoldingFormValues } from "@mybookkeeper/api-client/types/investments/holding-form-values";
import { emptyHoldingForm, holdingFormProblems, holdingToFormValues, toHoldingCreateRequest, toHoldingUpdateRequest } from "@mybookkeeper/api-client/utils/holdingForm";
import { isNotFound } from "@platform/core/utils/isNotFound";
import { deviceDecimalSeparator, FormSheet, FormSheetCancelButton, LoadingButton, useFieldChain, useToast } from "@platform/mobile";
import { useRef, useState } from "react";
import { Alert } from "react-native";
import { useDispatch } from "react-redux";
import { HOLDING_WRITE_MESSAGES as MESSAGES_WRITE, INVESTMENTS_SCREEN_MESSAGES as MESSAGES } from "../../constants/investments";
import type { HoldingFieldKey } from "../../types/HoldingFieldKey";
import type { AppDispatch } from "../../lib/store";
import { useFormSubmit } from "../shell/useFormSubmit";
import HoldingFormFields from "./HoldingFormFields";
import { holdingRemovalFailure, holdingWriteFailure } from "./holdingWriteFailure";
import { visibleHoldingProblems } from "./visibleHoldingProblems";

/** The failure to show: when the account an add found gone was the last one to add to, there is no other to pick. */
function shownFailure(failure: string | null, accountsLeft: number): string | null {
  return failure === MESSAGES_WRITE.accountGone && accountsLeft === 0 ? MESSAGES_WRITE.noAccountLeft : failure;
}

/** The toast after a save that landed: that it was saved or added, or that the holding turned out to be gone. */
function savedToast(wasGone: boolean, isEdit: boolean): string {
  if (wasGone) return MESSAGES_WRITE.gone;
  return isEdit ? MSG.saved : MSG.added;
}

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
  const { isBusy, failure, clearFailure, submit } = useFormSubmit();
  const [pending, setPending] = useState<"save" | "remove" | null>(null);
  // The keypad's mark is read once, so a prefill and what is read back from it always use the same one.
  const [decimalSeparator] = useState(deviceDecimalSeparator);
  const [opened] = useState<HoldingFormValues>(() => (holding ? holdingToFormValues(holding, decimalSeparator) : emptyHoldingForm(defaultAccountId ?? "")));
  const [values, setValues] = useState(opened);
  // What the person has typed in, so a problem is said only about that.
  const [touched, setTouched] = useState<ReadonlySet<keyof HoldingFormValues>>(new Set());

  const problems = holdingFormProblems(values, decimalSeparator);
  // An account that was deleted since the sheet opened is no longer one to add to, so another has to be picked.
  if (!holding && !accounts.some((account) => account.id === values.financialAccountId)) problems.financialAccountId = "account_required";
  const update = holding ? toHoldingUpdateRequest(opened, values, decimalSeparator) : null;
  const hasProblems = Object.keys(problems).length > 0;
  const hasChange = update === null || Object.keys(update).length > 0;
  const canSave = !isBusy && !hasProblems && hasChange;

  function change<K extends keyof HoldingFormValues>(field: K, value: HoldingFormValues[K]): void {
    // What was said about the last try is about what was typed then, except the warning that an add may have happened: that holds until the person has checked.
    if (failure !== MESSAGES_WRITE.addUnsure) clearFailure();
    setValues((current) => ({ ...current, [field]: value }));
    setTouched((current) => new Set(current).add(field));
  }

  /** One write at a time: a ref answers a second tap in the same frame, before React has redrawn the buttons. */
  const isWriting = useRef(false);
  const isConfirming = useRef(false);

  function reloadHoldings(): void {
    dispatch(holdingsApi.util.invalidateTags([...HOLDING_WRITE_TAGS]));
  }

  async function save(): Promise<void> {
    if (!canSave || isWriting.current) return;
    isWriting.current = true;
    setPending("save");
    let wasGone = false;
    const landed = await submit(
      async () => {
        try {
          if (holding && update) await updateHolding({ holdingId: holding.id, data: update }).unwrap();
          else await createHolding(toHoldingCreateRequest(values, decimalSeparator)).unwrap();
        } catch (error) {
          if (!isNotFound(error)) throw error;
          reloadHoldings();
          // Adding to an account that is gone says so here, and the account picker (reloaded above) no longer lists it; a holding that is gone is closed over with a toast.
          if (!holding) throw error;
          wasGone = true;
        }
      },
      (error) => holdingWriteFailure(error, holding ? "change" : "add"),
    );
    isWriting.current = false;
    setPending(null);
    if (!landed) return;
    onClose();
    showToast(savedToast(wasGone, holding !== null));
  }

  /** A holding already gone is what was asked for, but the list on screen still has it, so it is reloaded. */
  async function remove(removable: Holding): Promise<void> {
    if (isWriting.current) return;
    isWriting.current = true;
    let wasGone = false;
    setPending("remove");
    const landed = await submit(
      async () => {
        try {
          await deleteHolding(removable.id).unwrap();
        } catch (error) {
          if (!isNotFound(error)) throw error;
          wasGone = true;
          reloadHoldings();
        }
      },
      holdingRemovalFailure,
    );
    isWriting.current = false;
    setPending(null);
    if (!landed) return;
    onClose();
    showToast(wasGone ? MESSAGES.removeGone : MSG.removed);
  }

  function confirmRemove(removable: Holding): void {
    if (isWriting.current || isConfirming.current) return;
    isConfirming.current = true;
    const done = (): void => {
      isConfirming.current = false;
    };
    Alert.alert(
      MSG.removeTitle,
      MSG.removeDescription,
      [
        { text: MESSAGES.removeKeep, style: "cancel", onPress: done },
        {
          text: MSG.remove,
          style: "destructive",
          onPress: () => {
            done();
            void remove(removable);
          },
        },
      ],
      { cancelable: true, onDismiss: done },
    );
  }

  const chain = useFieldChain<HoldingFieldKey>(["ticker", "name", "quantity", "price", "costBasis"], { onLast: () => void save(), isLastBlocked: !canSave });
  const hasUnsavedChanges = JSON.stringify(values) !== JSON.stringify(opened);

  return (
    <FormSheet failure={shownFailure(failure, accounts.length)} hasUnsavedChanges={hasUnsavedChanges} isBusy={isBusy} isOpen onRequestClose={onClose} title={holding ? MSG.editTitle : MSG.addTitle}>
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
