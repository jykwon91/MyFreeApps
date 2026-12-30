import type { InsurancePolicyFormValues } from "@mybookkeeper/api-client/types/insurance/insurance-policy-form-values";
import { FREQUENCY_LABEL } from "@mybookkeeper/api-client/utils/insurancePolicyFormat";
import { POLICY_CARRIER_MAX, POLICY_NAME_MAX, POLICY_NOTES_MAX, POLICY_NUMBER_MAX } from "@mybookkeeper/api-client/constants/insurancePolicyFieldLimits";
import { INSURANCE_PREMIUM_FREQUENCIES } from "@mybookkeeper/api-client/constants/insurancePremiumFrequencies";
import type { InsurancePremiumFrequency } from "@mybookkeeper/api-client/types/insurance/insurance-premium-frequency";
import { characterCount } from "@platform/core/utils/characterCount";
import { Banner, FIELD_PRESETS, FormField, OptionSheet, PickerField, useFieldChain, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { POLICY_FORM_MESSAGES } from "../../constants/insuranceForm";
import { dateFromIso } from "../../lib/localDate";
import type { PolicyFormErrors } from "../../types/PolicyFormErrors";
import OptionalDateField from "../shell/OptionalDateField";

const NOT_BILLED = "none";

interface PolicyFormFieldsProps {
  values: InsurancePolicyFormValues;
  errors: PolicyFormErrors;
  onChange: (change: Partial<InsurancePolicyFormValues>) => void;
}

export default function PolicyFormFields({ values, errors, onChange }: PolicyFormFieldsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isBilledOpen, setIsBilledOpen] = useState(false);
  const fields = useFieldChain(["policyName", "carrier", "policyNumber", "coverage", "premium", "feesAndTaxes", "deductible", "windHail", "notes"]);
  const billed = values.premiumFrequency === "" ? POLICY_FORM_MESSAGES.billedNone : FREQUENCY_LABEL[values.premiumFrequency as InsurancePremiumFrequency];
  // A blank end date opens on the start date's day: a policy rarely ends before it begins.
  const dateStart = values.effectiveDate ? dateFromIso(values.effectiveDate) : new Date();

  return (
    <>
      <FormField
        {...fields.field("policyName")}
        error={errors.policyName}
        label={POLICY_FORM_MESSAGES.policyName}
        counter={characterCount(values.policyName, POLICY_NAME_MAX)}
        maxLength={POLICY_NAME_MAX}
        onChangeText={(policyName) => onChange({ policyName })}
        placeholder={POLICY_FORM_MESSAGES.policyNamePlaceholder}
        required
        value={values.policyName}
      />
      <FormField {...fields.field("carrier")} label={POLICY_FORM_MESSAGES.carrier} counter={characterCount(values.carrier, POLICY_CARRIER_MAX)} maxLength={POLICY_CARRIER_MAX} onChangeText={(carrier) => onChange({ carrier })} placeholder={POLICY_FORM_MESSAGES.carrierPlaceholder} value={values.carrier} />
      <FormField {...FIELD_PRESETS.code} {...fields.field("policyNumber")} label={POLICY_FORM_MESSAGES.policyNumber} counter={characterCount(values.policyNumber, POLICY_NUMBER_MAX)} maxLength={POLICY_NUMBER_MAX} onChangeText={(policyNumber) => onChange({ policyNumber })} value={values.policyNumber} />
      <OptionalDateField label={POLICY_FORM_MESSAGES.effectiveDate} onChange={(iso) => onChange({ effectiveDate: iso ?? "" })} startsAt={new Date()} value={values.effectiveDate || null} />
      <OptionalDateField error={errors.expirationDate} label={POLICY_FORM_MESSAGES.expirationDate} onChange={(iso) => onChange({ expirationDate: iso ?? "" })} startsAt={dateStart} value={values.expirationDate || null} />
      <FormField {...FIELD_PRESETS.decimal} {...fields.field("coverage")} error={errors.coverageDollars} label={POLICY_FORM_MESSAGES.coverage} onChangeText={(coverageDollars) => onChange({ coverageDollars })} value={values.coverageDollars} />

      <View style={{ gap: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {POLICY_FORM_MESSAGES.costHeading}
        </Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{POLICY_FORM_MESSAGES.costBlurb}</Text>
        <FormField {...FIELD_PRESETS.decimal} {...fields.field("premium")} error={errors.premiumDollars} label={POLICY_FORM_MESSAGES.premium} onChangeText={(premiumDollars) => onChange({ premiumDollars })} value={values.premiumDollars} />
        <PickerField hint={POLICY_FORM_MESSAGES.billedHint} label={POLICY_FORM_MESSAGES.billed} onPress={() => setIsBilledOpen(true)} valueLabel={billed} />
        {errors.premiumFrequency ? <Banner message={errors.premiumFrequency} /> : null}
        <FormField
          {...FIELD_PRESETS.decimal}
          {...fields.field("feesAndTaxes")}
          error={errors.feesAndTaxesDollars}
          hint={POLICY_FORM_MESSAGES.feesAndTaxesHint}
          label={POLICY_FORM_MESSAGES.feesAndTaxes}
          onChangeText={(feesAndTaxesDollars) => onChange({ feesAndTaxesDollars })}
          value={values.feesAndTaxesDollars}
        />
        <FormField {...FIELD_PRESETS.decimal} {...fields.field("deductible")} error={errors.deductibleDollars} label={POLICY_FORM_MESSAGES.deductible} onChangeText={(deductibleDollars) => onChange({ deductibleDollars })} value={values.deductibleDollars} />
        <FormField {...FIELD_PRESETS.decimal} {...fields.field("windHail")} error={errors.windHailPct} label={POLICY_FORM_MESSAGES.windHail} onChangeText={(windHailPct) => onChange({ windHailPct })} value={values.windHailPct} />
      </View>

      <FormField
        {...fields.target("notes")}
        label={POLICY_FORM_MESSAGES.notes}
        counter={characterCount(values.notes, POLICY_NOTES_MAX)}
        maxLength={POLICY_NOTES_MAX}
        multiline
        onChangeText={(notes) => onChange({ notes })}
        placeholder={POLICY_FORM_MESSAGES.notesPlaceholder}
        value={values.notes}
      />

      <OptionSheet
        isOpen={isBilledOpen}
        onClose={() => setIsBilledOpen(false)}
        onSelect={(choice) => {
          setIsBilledOpen(false);
          onChange({ premiumFrequency: choice === NOT_BILLED ? "" : choice });
        }}
        options={[
          { value: NOT_BILLED, label: POLICY_FORM_MESSAGES.billedNone },
          ...INSURANCE_PREMIUM_FREQUENCIES.map((frequency) => ({ value: frequency, label: FREQUENCY_LABEL[frequency] })),
        ]}
        title={POLICY_FORM_MESSAGES.billedTitle}
        value={values.premiumFrequency === "" ? NOT_BILLED : values.premiumFrequency}
      />
    </>
  );
}
