import { VENDOR_ADDRESS_MAX_LENGTH, VENDOR_EMAIL_MAX_LENGTH, VENDOR_NAME_MAX_LENGTH, VENDOR_PHONE_MAX_LENGTH } from "@mybookkeeper/api-client/constants/vendorForm";
import { VENDOR_CATEGORIES, VENDOR_CATEGORY_LABELS } from "@mybookkeeper/api-client/constants/vendorLabels";
import type { VendorCategory } from "@mybookkeeper/api-client/types/vendor/vendor-category";
import type { VendorFormValues } from "@mybookkeeper/api-client/types/vendor/vendor-form-values";
import type { VendorResponse } from "@mybookkeeper/api-client/types/vendor/vendor-response";
import { EMPTY_VENDOR_FORM, vendorDirtyFields, vendorFormProblems, vendorToFormValues } from "@mybookkeeper/api-client/utils/vendorForm";
import { characterCount } from "@platform/core/utils/characterCount";
import { Banner, deviceDecimalSeparator, FIELD_PRESETS, FormField, KeyboardAwareScroll, LoadingButton, OptionSheet, PickerField, SwitchRow, useDiscardPrompt, useFieldChain, useTheme } from "@platform/mobile";
import { useState } from "react";

import { VENDOR_FORM_MESSAGES as MESSAGES } from "../../constants/vendorForm";
import { useSaveVendor } from "./useSaveVendor";

const CATEGORY_OPTIONS = VENDOR_CATEGORIES.map((category) => ({ value: category, label: VENDOR_CATEGORY_LABELS[category] }));

/** Adds a vendor, or changes `original`. What's typed is kept here, so a reload can't overwrite it. */
export default function VendorFormScreen({ original }: { original: VendorResponse | null }) {
  const { spacing } = useTheme();
  const [decimalSeparator] = useState(deviceDecimalSeparator);
  const saved = original ? vendorToFormValues(original, decimalSeparator) : EMPTY_VENDOR_FORM;
  const [values, setValues] = useState<VendorFormValues>(saved);
  const [hasTried, setHasTried] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const { submit, isBusy, isLeaving, failure } = useSaveVendor(original, decimalSeparator);
  const fields = useFieldChain(["name", "phone", "email", "address", "hourlyRate", "flatRates"]);

  const problems = vendorFormProblems(values, decimalSeparator);
  const isDirty = Object.keys(vendorDirtyFields(values, saved, decimalSeparator)).length > 0;
  const locked = isBusy || isLeaving;
  const errorFor = (field: keyof VendorFormValues) => (hasTried ? problems[field] : undefined);

  useDiscardPrompt(isDirty && !isLeaving, isBusy);

  function edit<Field extends keyof VendorFormValues>(field: Field, value: VendorFormValues[Field]): void {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function save(): void {
    setHasTried(true);
    if (Object.keys(problems).length > 0) return;
    void submit(values);
  }

  return (
    <>
      <KeyboardAwareScroll contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg }} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled">
        {failure ? <Banner message={failure} /> : null}
        <FormField
          {...FIELD_PRESETS.otherName}
          {...fields.field("name")}
          editable={!locked}
          error={errorFor("name")}
          label={MESSAGES.name}
          counter={characterCount(values.name, VENDOR_NAME_MAX_LENGTH)}
          maxLength={VENDOR_NAME_MAX_LENGTH}
          onChangeText={(text) => edit("name", text)}
          required
          value={values.name}
        />
        <PickerField disabled={locked} label={MESSAGES.category} onPress={() => setIsPickerOpen(true)} valueLabel={VENDOR_CATEGORY_LABELS[values.category]} />
        <FormField
          {...FIELD_PRESETS.otherPhone}
          {...fields.field("phone")}
          editable={!locked}
          label={MESSAGES.phone}
          counter={characterCount(values.phone, VENDOR_PHONE_MAX_LENGTH)}
          maxLength={VENDOR_PHONE_MAX_LENGTH}
          onChangeText={(text) => edit("phone", text)}
          value={values.phone}
        />
        <FormField
          {...FIELD_PRESETS.otherEmail}
          {...fields.field("email")}
          editable={!locked}
          error={errorFor("email")}
          label={MESSAGES.email}
          counter={characterCount(values.email, VENDOR_EMAIL_MAX_LENGTH)}
          maxLength={VENDOR_EMAIL_MAX_LENGTH}
          onChangeText={(text) => edit("email", text)}
          value={values.email}
        />
        <FormField
          {...FIELD_PRESETS.otherAddress}
          {...fields.field("address")}
          editable={!locked}
          label={MESSAGES.address}
          counter={characterCount(values.address, VENDOR_ADDRESS_MAX_LENGTH)}
          maxLength={VENDOR_ADDRESS_MAX_LENGTH}
          onChangeText={(text) => edit("address", text)}
          value={values.address}
        />
        <FormField
          {...FIELD_PRESETS.decimal}
          {...fields.field("hourlyRate")}
          editable={!locked}
          error={errorFor("hourly_rate")}
          label={MESSAGES.hourlyRate}
          onChangeText={(text) => edit("hourly_rate", text)}
          placeholder={MESSAGES.hourlyRatePlaceholder}
          value={values.hourly_rate}
        />
        <FormField
          {...fields.target("flatRates")}
          editable={!locked}
          label={MESSAGES.flatRates}
          multiline
          onChangeText={(text) => edit("flat_rate_notes", text)}
          placeholder={MESSAGES.flatRatesPlaceholder}
          value={values.flat_rate_notes}
        />
        <SwitchRow disabled={locked} label={MESSAGES.preferred} onValueChange={(next) => edit("preferred", next)} value={values.preferred} />
        <FormField
          editable={!locked}
          label={MESSAGES.notes}
          multiline
          onChangeText={(text) => edit("notes", text)}
          value={values.notes}
        />
        <LoadingButton disabled={locked} isLoading={isBusy} loadingText={original ? MESSAGES.saving : MESSAGES.adding} onPress={save}>
          {original ? MESSAGES.save : MESSAGES.add}
        </LoadingButton>
      </KeyboardAwareScroll>
      <OptionSheet<VendorCategory>
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        onSelect={(category) => {
          setIsPickerOpen(false);
          edit("category", category);
        }}
        options={CATEGORY_OPTIONS}
        title={MESSAGES.chooseCategory}
        value={values.category}
      />
    </>
  );
}
