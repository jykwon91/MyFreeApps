import {
  useCreateFinancialAccountMutation,
  useDeleteFinancialAccountMutation,
  useRestoreFinancialAccountMutation,
  useUpdateFinancialAccountMutation,
} from "@mybookkeeper/api-client/store/financialAccountsApi";
import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import type { FinancialAccountCreateRequest } from "@mybookkeeper/api-client/types/financial-account/financial-account-create-request";
import type { FinancialAccountUpdateRequest } from "@mybookkeeper/api-client/types/financial-account/financial-account-update-request";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { useToast } from "@platform/mobile";
import { useState } from "react";
import { FINANCIAL_ACCOUNT_FORM_MESSAGES as MESSAGES } from "../../constants/financialAccountForm";
import type { FinancialAccountAction } from "../../types/FinancialAccountAction";
import { isoFromDate } from "../../lib/localDate";
import { useFormSubmit } from "../shell/useFormSubmit";
import { financialAccountWriteFailure } from "./financialAccountWriteFailure";

/**
 * Every change the account sheets make: add, change, close or reopen, set a balance, delete with Undo.
 * One at a time; a failure is kept for the sheet to show at its top, since a toast would sit behind it.
 * Each resolves true once it landed, so the sheet can close.
 */
export function useFinancialAccountWrites() {
  const { showToast } = useToast();
  const [createAccount] = useCreateFinancialAccountMutation();
  const [updateAccount] = useUpdateFinancialAccountMutation();
  const [deleteAccount] = useDeleteFinancialAccountMutation();
  const [restoreAccount] = useRestoreFinancialAccountMutation();
  const { isBusy, failure, submit } = useFormSubmit();
  const [action, setAction] = useState<FinancialAccountAction | null>(null);

  async function run(doing: FinancialAccountAction, write: () => Promise<unknown>, kind: "create" | "update" | "delete", done: string): Promise<boolean> {
    setAction(doing);
    const landed = await submit(write, (error) => financialAccountWriteFailure(error, kind));
    setAction(null);
    if (landed) showToast(done);
    return landed;
  }

  function add(data: FinancialAccountCreateRequest): Promise<boolean> {
    return run("save", () => createAccount(data).unwrap(), "create", MESSAGES.added);
  }

  function change(account: FinancialAccount, data: FinancialAccountUpdateRequest, done: string): Promise<boolean> {
    return run("save", () => updateAccount({ accountId: account.id, data }).unwrap(), "update", done);
  }

  /** Closing dates the account today; reopening clears the date. */
  function toggleClosed(account: FinancialAccount): Promise<boolean> {
    const isClosed = account.closed_on !== null;
    return run(
      "toggleClosed",
      () => updateAccount({ accountId: account.id, data: { closed_on: isClosed ? null : isoFromDate(new Date()) } }).unwrap(),
      "update",
      isClosed ? MESSAGES.reopenedToast : MESSAGES.closedToast,
    );
  }

  /** Undo says it is restoring, then that it is back or why not. */
  async function restore(account: FinancialAccount): Promise<void> {
    showToast(MESSAGES.restoring);
    try {
      await restoreAccount(account.id).unwrap();
      showToast(MESSAGES.restored);
    } catch (error) {
      if (!isCancelledRequest(error)) showToast(financialAccountWriteFailure(error, "restore"), "error");
    }
  }

  /** The toast that says it is gone carries Undo, which brings it back with its transactions' links. */
  async function remove(account: FinancialAccount): Promise<boolean> {
    setAction("delete");
    const landed = await submit(() => deleteAccount(account.id).unwrap(), (error) => financialAccountWriteFailure(error, "delete"));
    setAction(null);
    if (landed) {
      showToast(MESSAGES.deleted, "success", { label: MESSAGES.undo, accessibilityHint: MESSAGES.undoAltText, onPress: () => void restore(account) });
    }
    return landed;
  }

  return { add, change, toggleClosed, remove, isBusy, action, failure };
}
