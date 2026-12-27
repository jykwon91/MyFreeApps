import { TRANSACTION_ACCOUNT_MESSAGES as ACCOUNT_MESSAGES } from "@mybookkeeper/api-client/constants/transactionAccountMessages";
import { useListFinancialAccountsQuery } from "@mybookkeeper/api-client/store/financialAccountsApi";
import { LoadingRegion, OptionSheet, PickerField, SectionError, Skeleton } from "@platform/mobile";
import { useMemo, useState } from "react";
import { BANK_IMPORT_MESSAGES as MESSAGES } from "../../constants/bankImport";
import { NONE_OPTION_VALUE } from "../../constants/transactionEdit";
import { pickerLoadError } from "../../lib/pickerLoadError";
import { accountChoices } from "../transactions/transactionAccountChoices";

interface BankImportAccountFieldProps {
  /** An account's id, or null to leave the rows without one. */
  value: string | null;
  onChange: (accountId: string | null) => void;
  disabled: boolean;
}

/** Every imported row is filed under this account. Importing without one is always allowed, and so is having none to pick. */
export default function BankImportAccountField({ value, onChange, disabled }: BankImportAccountFieldProps) {
  const { currentData, error, isLoading, refetch } = useListFinancialAccountsQuery();
  const [isPicking, setIsPicking] = useState(false);
  const choices = useMemo(() => accountChoices(currentData?.items ?? [], value), [currentData, value]);

  const failure = pickerLoadError({ hasLoaded: currentData !== undefined, error, refetch }, MESSAGES.accountsFailed);
  if (failure) return <SectionError {...failure} />;
  if (isLoading || !currentData) {
    return (
      <LoadingRegion label={MESSAGES.loadingAccounts}>
        <Skeleton height={56} />
      </LoadingRegion>
    );
  }
  if (currentData.items.length === 0) return null;
  return (
    <>
      <PickerField
        disabled={disabled}
        label={ACCOUNT_MESSAGES.importLabel}
        onPress={() => setIsPicking(true)}
        valueLabel={choices.find((choice) => choice.value === value)?.label ?? ACCOUNT_MESSAGES.none}
      />
      <OptionSheet
        isOpen={isPicking}
        onClose={() => setIsPicking(false)}
        onSelect={(next) => {
          setIsPicking(false);
          onChange(next === NONE_OPTION_VALUE ? null : next);
        }}
        options={choices}
        title={MESSAGES.accountSheetTitle}
        value={value ?? NONE_OPTION_VALUE}
      />
    </>
  );
}
