import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import type { FinancialAccountFormValues } from "@mybookkeeper/api-client/types/financial-account/financial-account-form-values";
import {
  EMPTY_FINANCIAL_ACCOUNT_FORM,
  financialAccountFormProblems,
  financialAccountToFormValues,
  toFinancialAccountPayload,
} from "@mybookkeeper/api-client/utils/financialAccountForm";
import { sameFormValues } from "@platform/core/utils/sameFormValues";
import { deviceDecimalSeparator, FormSheet, FormSheetCancelButton, LoadingButton } from "@platform/mobile";
import { useRef, useState } from "react";
import { FINANCIAL_ACCOUNT_FORM_MESSAGES as MESSAGES } from "../../constants/financialAccountForm";
import { askOnce } from "../../lib/askOnce";
import FinancialAccountFormFields from "./FinancialAccountFormFields";
import { useFinancialAccountWrites } from "./useFinancialAccountWrites";

interface FinancialAccountSheetProps {
  /** The account to change, or null to add one. */
  account: FinancialAccount | null;
  onClose: () => void;
}

/** Adds an account, or changes every field of `account`, closes or reopens it, or deletes it (the toast then offers Undo). */
export default function FinancialAccountSheet({ account, onClose }: FinancialAccountSheetProps) {
  const [decimalSeparator] = useState(deviceDecimalSeparator);
  const [saved] = useState<FinancialAccountFormValues>(() => (account ? financialAccountToFormValues(account, decimalSeparator) : EMPTY_FINANCIAL_ACCOUNT_FORM));
  const [values, setValues] = useState(saved);
  const [hasTried, setHasTried] = useState(false);
  const writes = useFinancialAccountWrites();
  const asking = useRef(false);
  const problems = financialAccountFormProblems(values, decimalSeparator);
  const isClosed = account !== null && account.closed_on !== null;

  async function save(): Promise<void> {
    setHasTried(true);
    if (Object.keys(problems).length > 0) return;
    const payload = toFinancialAccountPayload(values, decimalSeparator);
    const landed = account ? await writes.change(account, payload, MESSAGES.saved) : await writes.add(payload);
    if (landed) onClose();
  }

  async function toggleClosed(): Promise<void> {
    if (account && (await writes.toggleClosed(account))) onClose();
  }

  async function remove(): Promise<void> {
    if (account && (await writes.remove(account))) onClose();
  }

  return (
    <FormSheet
      failure={writes.failure}
      hasUnsavedChanges={!sameFormValues(values, saved)}
      isBusy={writes.isBusy}
      isOpen
      onRequestClose={onClose}
      title={account ? MESSAGES.editTitle : MESSAGES.addTitle}
    >
      <FinancialAccountFormFields
        decimalSeparator={decimalSeparator}
        isBusy={writes.isBusy}
        onChange={(field, value) => setValues((current) => ({ ...current, [field]: value }))}
        problems={hasTried ? problems : {}}
        values={values}
      />
      <LoadingButton disabled={writes.isBusy && writes.action !== "save"} isLoading={writes.action === "save"} loadingText={MESSAGES.saving} onPress={() => void save()}>
        {account ? MESSAGES.saveEdit : MESSAGES.saveNew}
      </LoadingButton>
      {account ? (
        <>
          <LoadingButton
            disabled={writes.isBusy && writes.action !== "toggleClosed"}
            isLoading={writes.action === "toggleClosed"}
            loadingText={isClosed ? MESSAGES.reopening : MESSAGES.closing}
            onPress={() => void toggleClosed()}
            variant="secondary"
          >
            {isClosed ? MESSAGES.reopenAccount : MESSAGES.closeAccount}
          </LoadingButton>
          <LoadingButton
            disabled={writes.isBusy && writes.action !== "delete"}
            isLoading={writes.action === "delete"}
            loadingText={MESSAGES.deleting}
            onPress={() => askOnce(asking, MESSAGES.deleteTitle, MESSAGES.deleteDescription, { text: MESSAGES.deleteConfirm, style: "destructive", onPress: () => void remove() })}
            variant="destructive"
          >
            {MESSAGES.deleteAccount}
          </LoadingButton>
        </>
      ) : null}
      <FormSheetCancelButton>{MESSAGES.cancel}</FormSheetCancelButton>
    </FormSheet>
  );
}
