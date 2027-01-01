import { useListFinancialAccountsQuery } from "@mybookkeeper/api-client/store/financialAccountsApi";
import { financialAccountLabelMap } from "@mybookkeeper/api-client/utils/financialAccountLabelMap";
import { OptionSheet, PickerField } from "@platform/mobile";
import { useMemo, useState } from "react";
import { PICKER_LOAD_MESSAGES } from "../../constants/pickerLoad";
import { NONE_OPTION_VALUE } from "../../constants/transactionEdit";
import { pickerLoadError } from "../../lib/pickerLoadError";
import type { TransactionAccountValues } from "../../types/TransactionAccountValues";
import { accountChoices, accountFieldLabel, accountValueLabel, otherSideAccountId } from "./transactionAccountChoices";
import { fromChoice } from "./transactionCreateValues";

type AccountField = keyof TransactionAccountValues;

interface TransactionAccountFieldsProps extends TransactionAccountValues {
  isTransfer: boolean;
  onChange: (change: Partial<TransactionAccountValues>) => void;
}

/** Which account the money moved in; a transfer names both sides, the one it left and the one it arrived in. */
export default function TransactionAccountFields({ isTransfer, accountId, transferToAccountId, onChange }: TransactionAccountFieldsProps) {
  const { data, error, isLoading, refetch } = useListFinancialAccountsQuery();
  const [openField, setOpenField] = useState<AccountField | null>(null);
  const accountNames = useMemo(() => (data ? financialAccountLabelMap(data.items) : null), [data]);
  const current = openField === "transferToAccountId" ? transferToAccountId : accountId;
  const otherSide = openField ? otherSideAccountId(openField, isTransfer, { accountId, transferToAccountId }) : null;

  return (
    <>
      <PickerField
        disabled={isLoading}
        label={accountFieldLabel("accountId", isTransfer)}
        onPress={() => setOpenField("accountId")}
        valueLabel={accountValueLabel(accountId, accountNames, Boolean(error))}
      />
      {isTransfer ? (
        <PickerField
          disabled={isLoading}
          label={accountFieldLabel("transferToAccountId", isTransfer)}
          onPress={() => setOpenField("transferToAccountId")}
          valueLabel={accountValueLabel(transferToAccountId, accountNames, Boolean(error))}
        />
      ) : null}
      <OptionSheet
        emptyText={PICKER_LOAD_MESSAGES.accountsLoading}
        isOpen={openField !== null}
        loadError={pickerLoadError({ hasLoaded: data !== undefined, error, refetch }, PICKER_LOAD_MESSAGES.accountsFailed)}
        onClose={() => setOpenField(null)}
        onSelect={(value) => {
          if (openField) onChange({ [openField]: fromChoice(value) || null });
          setOpenField(null);
        }}
        options={data ? accountChoices(data.items, current, otherSide) : []}
        title={openField ? accountFieldLabel(openField, isTransfer) : ""}
        value={current ?? NONE_OPTION_VALUE}
      />
    </>
  );
}
