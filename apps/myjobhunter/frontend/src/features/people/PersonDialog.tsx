import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useForm, type SubmitHandler } from "react-hook-form";
import { X } from "lucide-react";
import { FieldFeedback, fieldFeedbackAria, LoadingButton, showError, showSuccess, extractErrorMessage } from "@platform/ui";
import { EMPTY_PERSON_FORM_VALUES } from "@myjobhunter/api-client/constants/emptyPersonFormValues";
import { PERSON_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import { PERSON_ROLE_OPTIONS } from "@myjobhunter/api-client/constants/personRoleOptions";
import { useCreatePersonMutation, useLazyGetPersonQuery, useUpdatePersonMutation } from "@myjobhunter/api-client/store/peopleApi";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import type { PersonFormField } from "@myjobhunter/api-client/types/person/person-form-field";
import type { PersonFormValues } from "@myjobhunter/api-client/types/person/person-form-values";
import { alreadySavedPersonId } from "@myjobhunter/api-client/utils/alreadySavedPersonId";
import { personChangedCurrent } from "@myjobhunter/api-client/utils/personChangedCurrent";
import { personCreateRequest } from "@myjobhunter/api-client/utils/personCreateRequest";
import { personFormCounters } from "@myjobhunter/api-client/utils/personFormCounters";
import { personFormValues } from "@myjobhunter/api-client/utils/personFormValues";
import { personServerErrors } from "@myjobhunter/api-client/utils/personServerErrors";
import { personUpdateRequest } from "@myjobhunter/api-client/utils/personUpdateRequest";
import { rebasedEdits } from "@myjobhunter/api-client/utils/rebasedEdits";
import { personFormResolver } from "@/lib/person-form-resolver";
import type { PersonDialogProps } from "@/types/people/person-dialog-props";

const INPUT_CLASS = "w-full min-h-[44px] border rounded-md px-3 py-2 text-sm bg-background aria-[invalid=true]:border-destructive";
const LABEL_CLASS = "block text-sm font-medium mb-1";

/**
 * Adds or edits a person. Stays open, with what was typed, when the save fails; a 422 puts the
 * server's reason under the field it names, and an already saved LinkedIn profile offers to open
 * that person. Mounted per target, so each one starts from its own values.
 * No `maxLength`: a pasted value over the limit would be cut silently, so the validator says so instead.
 * Sits above the application drawer (z-60).
 */
export default function PersonDialog({ target, companyId, applicationId, onClose, onOpenExisting }: PersonDialogProps) {
  // The person the edit is based on: who was opened, or who they turned out to be after a change made elsewhere.
  const [base, setBase] = useState<Person | null>(target.mode === "edit" ? target.person : null);
  const saved = base ? personFormValues(base) : undefined;
  const [createPerson, { isLoading: isCreating }] = useCreatePersonMutation();
  const [updatePerson, { isLoading: isUpdating }] = useUpdatePersonMutation();
  const [getPerson, { isFetching: isOpening }] = useLazyGetPersonQuery();
  const [existingId, setExistingId] = useState<string | null>(null);
  const isSaving = isCreating || isUpdating;
  const {
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors },
  } = useForm<PersonFormValues>({ defaultValues: saved ?? EMPTY_PERSON_FORM_VALUES, resolver: personFormResolver(saved) });

  const onSubmit: SubmitHandler<PersonFormValues> = async (values) => {
    setExistingId(null);
    try {
      if (base === null) {
        await createPerson(personCreateRequest(values, companyId, applicationId)).unwrap();
        showSuccess(MESSAGES.added);
      } else {
        const patch = personUpdateRequest(values, personFormValues(base));
        if (Object.keys(patch).length > 0) {
          await updatePerson({ id: base.id, patch, expectedUpdatedAt: base.updated_at }).unwrap();
          showSuccess(MESSAGES.updated);
        }
      }
      onClose();
    } catch (err) {
      const current = personChangedCurrent(err);
      if (current !== null && base !== null) {
        // What changed elsewhere shows as it is now, to review; the rest keeps what was typed. The next save goes on this version.
        reset(rebasedEdits(values, personFormValues(base), personFormValues(current)));
        setBase(current);
        showError(MESSAGES.changedElsewhere);
        return;
      }
      const duplicateId = alreadySavedPersonId(err);
      if (duplicateId !== null) {
        setExistingId(duplicateId);
        return;
      }
      for (const [field, message] of Object.entries(personServerErrors(err)) as [PersonFormField, string][]) {
        setError(field, { type: "server", message });
      }
      const failed = base === null ? MESSAGES.addFailed : MESSAGES.updateFailed;
      showError(`${failed}: ${extractErrorMessage(err)}`);
    }
  };

  async function openExisting(id: string): Promise<void> {
    try {
      onOpenExisting(await getPerson(id).unwrap());
    } catch (err) {
      showError(`${MESSAGES.openFailed}: ${extractErrorMessage(err)}`);
    }
  }

  const counters = personFormCounters(watch());
  const feedback = (field: PersonFormField) => ({ id: `person-${field}`, error: errors[field]?.message, counter: counters[field] });
  const textInput = (field: "name" | "title" | "email" | "linkedin_url", label: string, type: "text" | "email", placeholder?: string) => (
    <div>
      <label htmlFor={`person-${field}`} className={LABEL_CLASS}>{label}</label>
      <input
        id={`person-${field}`}
        type={type}
        inputMode={field === "linkedin_url" ? "url" : undefined}
        autoComplete="off"
        placeholder={placeholder}
        {...fieldFeedbackAria(feedback(field))}
        className={INPUT_CLASS}
        {...register(field)}
      />
      <FieldFeedback {...feedback(field)} />
    </div>
  );

  return (
    <Dialog.Root open onOpenChange={(open) => (open || isSaving ? undefined : onClose())}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50 z-[70]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-2rem)] max-w-lg max-h-[90vh] overflow-y-auto bg-card border rounded-lg shadow-lg z-[70] p-6">
          <div className="flex items-center justify-between mb-1">
            <Dialog.Title className="text-lg font-semibold">
              {target.mode === "add" ? MESSAGES.addTitle : MESSAGES.editTitle}
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={MESSAGES.close}
                disabled={isSaving}
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="text-sm text-muted-foreground mb-4">{MESSAGES.formHint}</Dialog.Description>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <fieldset disabled={isSaving} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {textInput("name", MESSAGES.nameLabel, "text")}
                {textInput("title", MESSAGES.titleLabel, "text")}
              </div>
              {textInput("linkedin_url", MESSAGES.linkedinLabel, "text", MESSAGES.linkedinPlaceholder)}
              {textInput("email", MESSAGES.emailLabel, "email")}
              <div>
                <label htmlFor="person-role" className={LABEL_CLASS}>{MESSAGES.roleLabel}</label>
                <select id="person-role" {...fieldFeedbackAria(feedback("role"))} className={INPUT_CLASS} {...register("role")}>
                  <option value="">{MESSAGES.noRole}</option>
                  {PERSON_ROLE_OPTIONS.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
                <FieldFeedback {...feedback("role")} />
              </div>
              <div>
                <label htmlFor="person-notes" className={LABEL_CLASS}>{MESSAGES.notesLabel}</label>
                <textarea
                  id="person-notes"
                  rows={3}
                  {...fieldFeedbackAria(feedback("notes"))}
                  className={`${INPUT_CLASS} resize-y`}
                  {...register("notes")}
                />
                <FieldFeedback {...feedback("notes")} />
              </div>
            </fieldset>

            {existingId !== null ? (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border border-destructive rounded-md p-3">
                <p className="text-sm">{MESSAGES.alreadySaved}</p>
                <LoadingButton
                  type="button"
                  variant="secondary"
                  isLoading={isOpening}
                  loadingText={MESSAGES.openExisting}
                  onClick={() => void openExisting(existingId)}
                  className="min-h-[44px]"
                >
                  {MESSAGES.openExisting}
                </LoadingButton>
              </div>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="min-h-[44px] px-4 py-2 text-sm border border-input rounded-md hover:bg-muted disabled:opacity-50"
              >
                {MESSAGES.cancel}
              </button>
              <LoadingButton type="submit" isLoading={isSaving} loadingText={MESSAGES.saving} className="min-h-[44px]">
                {target.mode === "add" ? MESSAGES.add : MESSAGES.save}
              </LoadingButton>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
