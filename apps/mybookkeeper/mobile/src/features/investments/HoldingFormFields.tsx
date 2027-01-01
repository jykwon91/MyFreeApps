import { HOLDING_PROBLEM_MESSAGES as PROBLEM, HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import { HOLDING_NAME_MAX_LENGTH, HOLDING_TICKER_MAX_LENGTH, SECURITY_TYPE_LABELS, SECURITY_TYPES } from "@mybookkeeper/api-client/constants/securityTypes";
import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import type { HoldingFormProblems } from "@mybookkeeper/api-client/types/investments/holding-form-problems";
import type { HoldingFormValues } from "@mybookkeeper/api-client/types/investments/holding-form-values";
import type { SecurityType } from "@mybookkeeper/api-client/types/investments/security-type";
import { financialAccountLabel } from "@mybookkeeper/api-client/utils/financialAccountLabel";
import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";
import { characterCount } from "@platform/core/utils/characterCount";
import { ChoiceGroup, FIELD_PRESETS, FormField, type FieldChain, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { INVESTMENTS_SCREEN_MESSAGES as MESSAGES } from "../../constants/investments";
import type { HoldingFieldKey } from "../../types/HoldingFieldKey";

const TYPE_CHOICES = SECURITY_TYPES.map((type) => ({ value: type, label: SECURITY_TYPE_LABELS[type] }));

interface HoldingFormFieldsProps {
  values: HoldingFormValues;
  /** Only the problems to say now (see visibleHoldingProblems). */
  problems: HoldingFormProblems;
  /** The accounts a holding can be added to; omitted when editing, since a holding stays in its account. */
  accounts?: readonly FinancialAccount[];
  chain: FieldChain<HoldingFieldKey>;
  /** The keypad's decimal mark, so an example number is one that can be typed. */
  decimalSeparator: DecimalSeparator;
  isDisabled: boolean;
  onChange: <K extends keyof HoldingFormValues>(field: K, value: HoldingFormValues[K]) => void;
}

/** Every field of the add and edit holding sheets. The numbers use the keypad's decimal pad; a share count keeps every decimal the person types. */
export default function HoldingFormFields({ values, problems, accounts, chain, decimalSeparator, isDisabled, onChange }: HoldingFormFieldsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const problemText = (field: keyof HoldingFormProblems): string | undefined => {
    const problem = problems[field];
    if (problem === "not_a_number") return MESSAGES.keypadNumberExample(decimalSeparator);
    if (problem === "ambiguous_number") return MESSAGES.ambiguousNumber(decimalSeparator);
    return problem ? PROBLEM[problem] : undefined;
  };
  return (
    <View pointerEvents={isDisabled ? "none" : "auto"} style={{ gap: spacing.md }}>
      {accounts ? (
        <View style={{ gap: spacing.xs }}>
          <ChoiceGroup disabled={isDisabled} error={problemText("financialAccountId")} label={MSG.fieldAccount} onChange={(id) => onChange("financialAccountId", id)} options={accounts.map((account) => ({ value: account.id, label: financialAccountLabel(account) }))} required value={values.financialAccountId} />
          <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{MSG.balanceHint}</Text>
        </View>
      ) : null}
      <FormField
        {...FIELD_PRESETS.code}
        {...chain.field("ticker")}
        autoCapitalize="characters"
        editable={!isDisabled}
        error={problemText("ticker")}
        hint={MSG.tickerHint}
        label={MSG.fieldTicker}
        counter={characterCount(values.ticker, HOLDING_TICKER_MAX_LENGTH)}
        maxLength={HOLDING_TICKER_MAX_LENGTH}
        onChangeText={(ticker) => onChange("ticker", ticker)}
        placeholder={MESSAGES.tickerPlaceholder}
        value={values.ticker}
      />
      <FormField
        {...chain.field("name")}
        editable={!isDisabled}
        error={problemText("name")}
        label={MSG.fieldName}
        counter={characterCount(values.name, HOLDING_NAME_MAX_LENGTH)}
        maxLength={HOLDING_NAME_MAX_LENGTH}
        onChangeText={(name) => onChange("name", name)}
        value={values.name}
      />
      <ChoiceGroup<SecurityType> disabled={isDisabled} label={MSG.fieldType} onChange={(securityType) => onChange("securityType", securityType)} options={TYPE_CHOICES} required value={values.securityType} />
      <FormField
        {...FIELD_PRESETS.decimal}
        {...chain.field("quantity")}
        editable={!isDisabled}
        error={problemText("quantity")}
        label={MSG.fieldQuantity}
        onChangeText={(quantity) => onChange("quantity", quantity)}
        required
        value={values.quantity}
      />
      <FormField
        {...FIELD_PRESETS.decimal}
        {...chain.field("price")}
        editable={!isDisabled}
        error={problemText("price")}
        label={MSG.fieldPrice}
        onChangeText={(price) => onChange("price", price)}
        required
        value={values.price}
      />
      <FormField
        {...FIELD_PRESETS.decimal}
        {...chain.field("costBasis")}
        editable={!isDisabled}
        error={problemText("costBasis")}
        hint={MSG.costBasisHint}
        label={MSG.fieldCostBasis}
        onChangeText={(costBasis) => onChange("costBasis", costBasis)}
        value={values.costBasis}
      />
    </View>
  );
}
