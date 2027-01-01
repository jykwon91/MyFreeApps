import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import { DEFAULT_TRANSACTION_SCOPE } from "@mybookkeeper/api-client/constants/transactionScopes";
import { DEFAULT_CATEGORY_FOR_TYPE } from "@mybookkeeper/api-client/constants/transactionTypes";
import { propertyFor, spendingCategoryFor, taxRelevantFor } from "@mybookkeeper/api-client/utils/transactionScopeRules";
import { NONE_CHOICE } from "../../constants/transactionCreateOptions";
import { NONE_OPTION_VALUE } from "../../constants/transactionEdit";
import { isoFromDate } from "../../lib/localDate";
import type { TransactionChoice } from "../../types/TransactionChoice";
import type { TransactionCreateValues } from "../../types/TransactionCreateValues";
import { moneyInputError } from "@mybookkeeper/api-client/utils/moneyInputError";
import { normalizeMoneyText } from "@mybookkeeper/api-client/utils/normalizeMoneyText";
import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";
import { taxYearOf } from "@mybookkeeper/api-client/utils/transactionTaxYear";

/** What the website opens its form with: today, an expense, maintenance, a rental. */
export function blankCreateValues(today: Date): TransactionCreateValues {
  return {
    date: isoFromDate(today),
    type: "expense",
    amount: "",
    vendor: "",
    description: "",
    category: DEFAULT_CATEGORY_FOR_TYPE.expense,
    propertyId: null,
    accountId: null,
    transferToAccountId: null,
    channel: "",
    paymentMethod: "",
    taxRelevant: false,
    scope: DEFAULT_TRANSACTION_SCOPE,
    spendingCategoryId: null,
  };
}

export function createAmountError(values: TransactionCreateValues, decimalSeparator: DecimalSeparator): string | undefined {
  return moneyInputError(values.amount, decimalSeparator);
}

/**
 * The same body the website sends: the tax year follows the date, and empty fields go as null.
 * The amount goes as "1234.56" however it was typed; one createAmountError refuses never gets here.
 */
export function createPayload(values: TransactionCreateValues, decimalSeparator: DecimalSeparator): Partial<Transaction> {
  return {
    transaction_date: values.date,
    tax_year: taxYearOf(values.date),
    vendor: values.vendor.trim() || null,
    description: values.description.trim() || null,
    amount: normalizeMoneyText(values.amount, decimalSeparator) ?? "",
    transaction_type: values.type,
    category: values.category,
    property_id: propertyFor(values.scope, values.propertyId),
    account_id: values.accountId,
    transfer_to_account_id: values.type === "transfer" ? values.transferToAccountId : null,
    tax_relevant: taxRelevantFor(values.type, values.scope, values.taxRelevant),
    channel: values.channel || null,
    payment_method: values.paymentMethod || null,
    is_manual: true,
    transaction_scope: values.scope,
    spending_category_id: spendingCategoryFor(values.scope, values.spendingCategoryId),
  };
}

export function choiceLabel(choices: readonly TransactionChoice[], value: string): string {
  return choices.find((choice) => choice.value === (value || NONE_OPTION_VALUE))?.label ?? NONE_CHOICE.label;
}

/** A pick from a sheet as a form keeps it: the "none" choice is empty. */
export function fromChoice(value: string): string {
  return value === NONE_OPTION_VALUE ? "" : value;
}
