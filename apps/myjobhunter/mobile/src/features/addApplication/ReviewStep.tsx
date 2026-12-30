import { addApplicationFormCounters } from "@myjobhunter/api-client/utils/addApplicationFormCounters";
import type { RemoteType } from "@myjobhunter/api-client/types/application/remote-type";
import { FormField, LoadingButton, OptionSheet, PickerField, useFieldChain } from "@platform/mobile";
import type { AddApplicationFormValues } from "@myjobhunter/api-client/types/application/add-application-form-values";
import { localToday } from "@platform/core/utils/localToday";
import { useState } from "react";
import { ADD_APPLICATION_MESSAGES as MESSAGES, MULTILINE_MIN_HEIGHT, REMOTE_TYPE_OPTIONS } from "../../constants/addApplication";
import type { ReviewStepProps } from "../../types/ReviewStepProps";
import DateField from "../../components/forms/DateField";
import CompanyField from "./CompanyField";
import PostedSalaryFields from "./PostedSalaryFields";
import ReviewSummary from "./ReviewSummary";

/** The form to check and save: company, role, location, remote, posted salary, the day applied and notes, as on the website. */
export default function ReviewStep({ review, values, errors, onEdit, onChangeCompany, onSave, isSaving, isLocked }: ReviewStepProps) {
  const [isRemoteOpen, setIsRemoteOpen] = useState(false);
  const locked = isSaving || isLocked;
  const remoteLabel = REMOTE_TYPE_OPTIONS.find((option) => option.value === values.remote_type)?.label ?? "";
  const counters = addApplicationFormCounters(values, "always");
  const showSummary = review.sourceUrl !== null || review.summary !== null;
  const fields = useFieldChain<keyof AddApplicationFormValues>(["role_title", "location", "posted_salary_min", "posted_salary_max", "notes"]);

  return (
    <>
      {showSummary ? <ReviewSummary sourceUrl={review.sourceUrl} summary={review.summary} /> : null}
      <CompanyField company={review.company} disabled={locked} onPress={onChangeCompany} />
      <FormField
        {...fields.field("role_title")}
        editable={!locked}
        counter={counters.role_title}
        error={errors.role_title}
        label={MESSAGES.roleLabel}
        onChangeText={(text) => onEdit("role_title", text)}
        placeholder={MESSAGES.rolePlaceholder}
        required
        value={values.role_title}
      />
      <FormField
        {...fields.field("location")}
        editable={!locked}
        counter={counters.location}
        error={errors.location}
        label={MESSAGES.locationLabel}
        onChangeText={(text) => onEdit("location", text)}
        placeholder={MESSAGES.locationPlaceholder}
        value={values.location}
      />
      <PickerField disabled={locked} label={MESSAGES.remoteLabel} onPress={() => setIsRemoteOpen(true)} valueLabel={remoteLabel} />
      <PostedSalaryFields disabled={locked} errors={errors} fields={fields} onEdit={onEdit} values={values} />
      <DateField
        disabled={locked}
        error={errors.applied_on}
        label={MESSAGES.appliedOnLabel}
        maximumDate={localToday()}
        onChange={(day) => onEdit("applied_on", day)}
        required
        value={values.applied_on}
      />
      <FormField
        {...fields.target("notes")}
        editable={!locked}
        counter={counters.notes}
        error={errors.notes}
        inputStyle={{ minHeight: MULTILINE_MIN_HEIGHT }}
        label={MESSAGES.notesLabel}
        multiline
        onChangeText={(text) => onEdit("notes", text)}
        placeholder={MESSAGES.notesPlaceholder}
        value={values.notes}
      />
      <LoadingButton disabled={isLocked} isLoading={isSaving} loadingText={MESSAGES.saving} onPress={onSave}>
        {MESSAGES.save}
      </LoadingButton>
      <OptionSheet<RemoteType>
        isOpen={isRemoteOpen}
        onClose={() => setIsRemoteOpen(false)}
        onSelect={(value) => {
          onEdit("remote_type", value);
          setIsRemoteOpen(false);
        }}
        options={REMOTE_TYPE_OPTIONS}
        title={MESSAGES.remoteTitle}
        value={values.remote_type}
      />
    </>
  );
}
