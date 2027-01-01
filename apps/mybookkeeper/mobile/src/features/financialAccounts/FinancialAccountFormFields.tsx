import {
  FINANCIAL_ACCOUNT_INSTITUTION_MAX_LENGTH,
  FINANCIAL_ACCOUNT_MASK_MAX_LENGTH,
  FINANCIAL_ACCOUNT_NAME_MAX_LENGTH,
  MORTGAGE_ACCOUNT_TYPE,
} from "@mybookkeeper/api-client/constants/financialAccountTypes";
import { financialAccountProblemMessages } from "@mybookkeeper/api-client/constants/financialAccountFormText";
import type { FinancialAccountFormProblems } from "@mybookkeeper/api-client/types/financial-account/financial-account-form-problems";
import type { FinancialAccountFormValues } from "@mybookkeeper/api-client/types/financial-account/financial-account-form-values";
import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";
import { characterCount } from "@platform/core/utils/characterCount";
import { limitTypedText } from "@platform/core/utils/limitTypedText";
import { FIELD_PRESETS, FormField, useFieldChain, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FINANCIAL_ACCOUNT_FORM_MESSAGES as MESSAGES } from "../../constants/financialAccountForm";
import FinancialAccountBalanceFields from "./FinancialAccountBalanceFields";
import FinancialAccountTypeField from "./FinancialAccountTypeField";
import MortgageLinkField from "./MortgageLinkField";

interface FinancialAccountFormFieldsProps {
  values: FinancialAccountFormValues;
  onChange: (field: keyof FinancialAccountFormValues, value: string) => void;
  /** Only shown once the person has tried to save, so a half-typed form isn't scolded. */
  problems: FinancialAccountFormProblems;
  decimalSeparator: DecimalSeparator;
  isBusy: boolean;
}

/**
 * Every field of the add and edit sheets. The limits are enforced by cutting what is typed, never by the
 * native `maxLength`, which counts UTF-16 units where the server counts characters; each shows `used / max`.
 */
export default function FinancialAccountFormFields({ values, onChange, problems, decimalSeparator, isBusy }: FinancialAccountFormFieldsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const messages = financialAccountProblemMessages(decimalSeparator);
  const problemText = (field: keyof FinancialAccountFormValues) => (problems[field] ? messages[problems[field]] : undefined);
  const fields = useFieldChain<"name" | "institutionName" | "mask" | "balanceDollars">(["name", "institutionName", "mask", "balanceDollars"]);
  const limited = (field: "name" | "institutionName" | "mask", max: number) => (text: string) => onChange(field, limitTypedText(values[field], text, max));

  return (
    <View style={{ gap: spacing.md }}>
      <FormField
        {...FIELD_PRESETS.otherDetails}
        {...fields.field("name")}
        autoCapitalize="words"
        counter={characterCount(values.name, FINANCIAL_ACCOUNT_NAME_MAX_LENGTH)}
        editable={!isBusy}
        error={problemText("name")}
        label={MESSAGES.name}
        onChangeText={limited("name", FINANCIAL_ACCOUNT_NAME_MAX_LENGTH)}
        placeholder={MESSAGES.namePlaceholder}
        required
        value={values.name}
      />
      <FinancialAccountTypeField disabled={isBusy} error={problemText("accountType")} onChange={(value) => onChange("accountType", value)} value={values.accountType} />
      <FormField
        {...FIELD_PRESETS.otherDetails}
        {...fields.field("institutionName")}
        autoCapitalize="words"
        counter={characterCount(values.institutionName, FINANCIAL_ACCOUNT_INSTITUTION_MAX_LENGTH)}
        editable={!isBusy}
        label={MESSAGES.institution}
        onChangeText={limited("institutionName", FINANCIAL_ACCOUNT_INSTITUTION_MAX_LENGTH)}
        placeholder={MESSAGES.institutionPlaceholder}
        value={values.institutionName}
      />
      <FormField
        {...FIELD_PRESETS.code}
        {...fields.field("mask")}
        counter={characterCount(values.mask, FINANCIAL_ACCOUNT_MASK_MAX_LENGTH)}
        editable={!isBusy}
        error={problemText("mask")}
        hint={MESSAGES.maskHint}
        label={MESSAGES.mask}
        onChangeText={limited("mask", FINANCIAL_ACCOUNT_MASK_MAX_LENGTH)}
        placeholder={MESSAGES.maskPlaceholder}
        value={values.mask}
      />
      <FinancialAccountBalanceFields
        balanceChain={fields.field("balanceDollars")}
        decimalSeparator={decimalSeparator}
        isBusy={isBusy}
        onChange={onChange}
        problems={problems}
        values={values}
      />
      {values.accountType === MORTGAGE_ACCOUNT_TYPE ? (
        <View style={{ gap: spacing.xs }}>
          <MortgageLinkField disabled={isBusy} onChange={(mortgageId) => onChange("mortgageId", mortgageId)} value={values.mortgageId} />
          <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MESSAGES.mortgageHint}</Text>
        </View>
      ) : null}
    </View>
  );
}
