import { useUpsertInsuranceBenchmarkMutation } from "@mybookkeeper/api-client/store/insuranceBenchmarksApi";
import type { InsuranceBenchmark } from "@mybookkeeper/api-client/types/insurance/insurance-benchmark";
import type { InsuranceBenchmarkFormValues } from "@mybookkeeper/api-client/types/insurance/insurance-benchmark-form-values";
import { BENCHMARK_NOTES_MAX_LENGTH, BENCHMARK_SOURCE_MAX_LENGTH, INSURANCE_BENCHMARK_REGION_MAX_LENGTH } from "@mybookkeeper/api-client/constants/benchmarkForm";
import { benchmarkFormPayload, benchmarkFormProblems, benchmarkToFormValues } from "@mybookkeeper/api-client/utils/insuranceBenchmarkForm";
import { characterCount } from "@platform/core/utils/characterCount";
import { deviceDecimalSeparator, FIELD_PRESETS, FormField, FormSheet, FormSheetCancelButton, LoadingButton, useFieldChain, useToast } from "@platform/mobile";
import { useState } from "react";
import { MARKET_MESSAGES } from "../../constants/insuranceMarket";
import { dateFromIso } from "../../lib/localDate";
import { useTodayIso } from "../../lib/useTodayIso";
import OptionalDateField from "../shell/OptionalDateField";
import { useFormSubmit } from "../shell/useFormSubmit";
import { marketSaveFailure } from "./marketFailure";

interface MarketPremiumSheetProps {
  existing: InsuranceBenchmark | null | undefined;
  onClose: () => void;
}

export default function MarketPremiumSheet({ existing, onClose }: MarketPremiumSheetProps) {
  const { showToast } = useToast();
  const todayIso = useTodayIso();
  const [upsert] = useUpsertInsuranceBenchmarkMutation();
  const { isBusy, failure, clearFailure, submit } = useFormSubmit();
  const [decimalSeparator] = useState(deviceDecimalSeparator);
  const [initial] = useState(() => benchmarkToFormValues(existing, todayIso, decimalSeparator));
  const [values, setValues] = useState<InsuranceBenchmarkFormValues>(initial);
  const [showError, setShowError] = useState(false);
  const fields = useFieldChain(["premium", "coverage", "region", "source", "notes"]);
  const payload = benchmarkFormPayload(values, todayIso, decimalSeparator);
  const problems = showError ? benchmarkFormProblems(values, todayIso, decimalSeparator) : {};
  const isDirty = JSON.stringify(values) !== JSON.stringify(initial);

  function change(next: Partial<InsuranceBenchmarkFormValues>): void {
    clearFailure();
    setValues((current) => ({ ...current, ...next }));
  }

  async function save(): Promise<void> {
    if (!payload) {
      setShowError(true);
      return;
    }
    if (await submit(() => upsert(payload).unwrap(), marketSaveFailure)) {
      showToast(MARKET_MESSAGES.saved);
      onClose();
    }
  }

  return (
    <FormSheet failure={failure} hasUnsavedChanges={isDirty} isBusy={isBusy} isOpen onRequestClose={onClose} title={existing ? MARKET_MESSAGES.update : MARKET_MESSAGES.record}>
      <FormField {...FIELD_PRESETS.decimal} {...fields.field("premium")} error={problems.premium} label={MARKET_MESSAGES.premium} onChangeText={(premium) => change({ premium })} required value={values.premium} />
      <FormField {...FIELD_PRESETS.decimal} {...fields.field("coverage")} error={problems.coverage} hint={MARKET_MESSAGES.coverageHint} label={MARKET_MESSAGES.coverage} onChangeText={(coverage) => change({ coverage })} required value={values.coverage} />
      <FormField {...fields.field("region")} error={problems.regionLabel} label={MARKET_MESSAGES.region} counter={characterCount(values.regionLabel, INSURANCE_BENCHMARK_REGION_MAX_LENGTH)} maxLength={INSURANCE_BENCHMARK_REGION_MAX_LENGTH} onChangeText={(regionLabel) => change({ regionLabel })} placeholder={MARKET_MESSAGES.regionPlaceholder} value={values.regionLabel} />
      <FormField {...fields.field("source")} error={problems.source} label={MARKET_MESSAGES.source} counter={characterCount(values.source, BENCHMARK_SOURCE_MAX_LENGTH)} maxLength={BENCHMARK_SOURCE_MAX_LENGTH} onChangeText={(source) => change({ source })} placeholder={MARKET_MESSAGES.sourcePlaceholder} value={values.source} />
      <OptionalDateField error={problems.observedOn} label={MARKET_MESSAGES.observedOn} maximumDate={new Date()} onChange={(iso) => change({ observedOn: iso ?? todayIso })} required startsAt={dateFromIso(values.observedOn)} value={values.observedOn} />
      <FormField {...fields.target("notes")} error={problems.notes} label={MARKET_MESSAGES.notes} counter={characterCount(values.notes, BENCHMARK_NOTES_MAX_LENGTH)} maxLength={BENCHMARK_NOTES_MAX_LENGTH} multiline onChangeText={(notes) => change({ notes })} value={values.notes} />
      <LoadingButton disabled={isBusy} isLoading={isBusy} loadingText={MARKET_MESSAGES.saving} onPress={() => void save()}>
        {MARKET_MESSAGES.save}
      </LoadingButton>
      <FormSheetCancelButton>{MARKET_MESSAGES.cancel}</FormSheetCancelButton>
    </FormSheet>
  );
}
