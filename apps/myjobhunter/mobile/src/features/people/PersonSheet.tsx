import { EMPTY_PERSON_FORM_VALUES } from "@myjobhunter/api-client/constants/emptyPersonFormValues";
import { PERSON_MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import { useCreatePersonMutation, useLazyGetPersonQuery, useUpdatePersonMutation } from "@myjobhunter/api-client/store/peopleApi";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import type { PersonFormValues } from "@myjobhunter/api-client/types/person/person-form-values";
import type { PersonServerErrors } from "@myjobhunter/api-client/types/person/person-server-errors";
import { alreadySavedPersonId } from "@myjobhunter/api-client/utils/alreadySavedPersonId";
import { hasPersonFormErrors } from "@myjobhunter/api-client/utils/hasPersonFormErrors";
import { personChangedCurrent } from "@myjobhunter/api-client/utils/personChangedCurrent";
import { personCreateRequest } from "@myjobhunter/api-client/utils/personCreateRequest";
import { personFieldMessage } from "@myjobhunter/api-client/utils/personFieldMessage";
import { personFormCounters } from "@myjobhunter/api-client/utils/personFormCounters";
import { personSentValues } from "@myjobhunter/api-client/utils/personSentValues";
import { personFormErrors } from "@myjobhunter/api-client/utils/personFormErrors";
import { personFormValues } from "@myjobhunter/api-client/utils/personFormValues";
import { personServerErrors } from "@myjobhunter/api-client/utils/personServerErrors";
import { personUpdateRequest } from "@myjobhunter/api-client/utils/personUpdateRequest";
import { rebasedEdits } from "@myjobhunter/api-client/utils/rebasedEdits";
import { sameFormValues } from "@platform/core/utils/sameFormValues";
import { ChoiceGroup, FIELD_PRESETS, FormField, FormSheet, LoadingButton, useFieldChain, useTheme, useToast } from "@platform/mobile";
import { useState } from "react";
import { Text } from "react-native";
import SheetButtons from "../../components/forms/SheetButtons";
import { PHONE_PEOPLE_MESSAGES as MESSAGES } from "../../constants/people";
import { PERSON_ROLE_CHOICES } from "../../constants/personRoleChoices";
import { createFailure, readFailure, writeFailure } from "../../lib/writeFailure";
import type { PersonSheetProps } from "../../types/PersonSheetProps";

/**
 * Adds or edits a person. Problems show under their fields, the server's 422 reasons included; a
 * failed save shows at the top and keeps what was typed; an already saved LinkedIn profile offers
 * to open that person in this same sheet. No `maxLength`: a pasted value over the limit would be
 * cut silently, so the validator says so instead.
 */
export default function PersonSheet({ companyId, applicationId, person, onClose }: PersonSheetProps) {
  const { colors, fontSize } = useTheme();
  const { showToast } = useToast();
  const [createPerson, { isLoading: isCreating }] = useCreatePersonMutation();
  const [updatePerson, { isLoading: isUpdating }] = useUpdatePersonMutation();
  const [getPerson, { isFetching: isOpening }] = useLazyGetPersonQuery();
  const [editing, setEditing] = useState<Person | null>(person);
  const saved = editing ? personFormValues(editing) : undefined;
  const [values, setValues] = useState<PersonFormValues>(saved ?? EMPTY_PERSON_FORM_VALUES);
  const [hasTried, setHasTried] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [existingId, setExistingId] = useState<string | null>(null);
  // What the server's 422 said about each field, until that field is changed.
  const [serverErrors, setServerErrors] = useState<PersonServerErrors>({});
  const counters = personFormCounters(personSentValues(values), "always");
  const fields = useFieldChain(["name", "title", "linkedIn", "email", "notes"]);
  const errors = hasTried ? personFormErrors(values, saved) : {};
  const isSaving = isCreating || isUpdating;

  function change<Field extends keyof PersonFormValues>(field: Field) {
    return (value: PersonFormValues[Field]) => {
      setValues((current) => ({ ...current, [field]: value }));
      setServerErrors(({ [field]: _changed, ...rest }) => rest);
      if (field === "linkedin_url") setExistingId(null);
    };
  }

  async function save(): Promise<void> {
    setHasTried(true);
    if (hasPersonFormErrors(personFormErrors(values, saved))) return;
    setFailure(null);
    setExistingId(null);
    try {
      if (editing) {
        const patch = personUpdateRequest(values, personFormValues(editing));
        if (Object.keys(patch).length > 0) {
          await updatePerson({ id: editing.id, patch, expectedUpdatedAt: editing.updated_at }).unwrap();
          showToast(MESSAGES.updated);
        }
      } else {
        await createPerson(personCreateRequest(values, companyId, applicationId)).unwrap();
        showToast(MESSAGES.added);
      }
      onClose();
    } catch (error) {
      const current = personChangedCurrent(error);
      if (current !== null && editing) {
        // What changed elsewhere shows as it is now, to review; the rest keeps what was typed. The next save goes on this version.
        setValues(rebasedEdits(values, personFormValues(editing), personFormValues(current)));
        setEditing(current);
        setHasTried(false);
        setServerErrors({});
        setFailure(PERSON_MESSAGES.changedElsewhere);
        return;
      }
      const duplicateId = alreadySavedPersonId(error);
      if (duplicateId !== null) {
        setExistingId(duplicateId);
        setFailure(PERSON_MESSAGES.alreadySaved);
        return;
      }
      const blamed = personServerErrors(error);
      setServerErrors(blamed);
      if (Object.keys(blamed).length > 0) setFailure(MESSAGES.checkFields);
      else if (editing) setFailure(writeFailure(error, MESSAGES.couldntUpdate, MESSAGES.gonePerson));
      else setFailure(createFailure(error, { failed: MESSAGES.couldntCreate, checkWhere: MESSAGES.checkWhere, gone: MESSAGES.goneCompany }));
    }
  }

  async function openExisting(id: string): Promise<void> {
    try {
      const existing = await getPerson(id).unwrap();
      setEditing(existing);
      setValues(personFormValues(existing));
      setHasTried(false);
      setServerErrors({});
      setExistingId(null);
      setFailure(null);
    } catch (error) {
      setFailure(readFailure(error, MESSAGES.couldntOpen, MESSAGES.gonePerson));
    }
  }

  return (
    <FormSheet
      failure={failure}
      hasUnsavedChanges={!sameFormValues(values, saved ?? EMPTY_PERSON_FORM_VALUES)}
      isBusy={isSaving}
      isOpen
      onRequestClose={onClose}
      title={editing ? PERSON_MESSAGES.editTitle : PERSON_MESSAGES.addTitle}
    >
      {existingId !== null ? (
        <LoadingButton isLoading={isOpening} loadingText={PERSON_MESSAGES.openExisting} onPress={() => void openExisting(existingId)} variant="secondary">
          {PERSON_MESSAGES.openExisting}
        </LoadingButton>
      ) : null}
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PERSON_MESSAGES.formHint}</Text>
      <FormField
        {...FIELD_PRESETS.otherName}
        {...fields.field("name")}
        editable={!isSaving}
        counter={counters.name}
        error={personFieldMessage(errors, serverErrors, "name")}
        label={PERSON_MESSAGES.nameLabel}
        onChangeText={change("name")}
        value={values.name}
      />
      <FormField
        {...FIELD_PRESETS.otherDetails}
        {...fields.field("title")}
        editable={!isSaving}
        counter={counters.title}
        error={personFieldMessage(errors, serverErrors, "title")}
        label={PERSON_MESSAGES.titleLabel}
        onChangeText={change("title")}
        value={values.title}
      />
      <FormField
        {...FIELD_PRESETS.url}
        {...fields.field("linkedIn")}
        editable={!isSaving}
        counter={counters.linkedin_url}
        error={personFieldMessage(errors, serverErrors, "linkedin_url")}
        label={PERSON_MESSAGES.linkedinLabel}
        onChangeText={change("linkedin_url")}
        placeholder={PERSON_MESSAGES.linkedinPlaceholder}
        value={values.linkedin_url}
      />
      <FormField
        {...FIELD_PRESETS.otherEmail}
        {...fields.field("email")}
        editable={!isSaving}
        counter={counters.email}
        error={personFieldMessage(errors, serverErrors, "email")}
        label={PERSON_MESSAGES.emailLabel}
        onChangeText={change("email")}
        value={values.email}
      />
      <ChoiceGroup disabled={isSaving} label={PERSON_MESSAGES.roleLabel} onChange={change("role")} options={PERSON_ROLE_CHOICES} value={values.role} />
      <FormField
        {...fields.target("notes")}
        editable={!isSaving}
        counter={counters.notes}
        error={personFieldMessage(errors, serverErrors, "notes")}
        label={PERSON_MESSAGES.notesLabel}
        multiline
        onChangeText={change("notes")}
        value={values.notes}
      />
      <SheetButtons
        cancelLabel={PERSON_MESSAGES.cancel}
        isSubmitting={isSaving}
        onSubmit={save}
        submitLabel={editing ? PERSON_MESSAGES.save : PERSON_MESSAGES.add}
        submittingLabel={PERSON_MESSAGES.saving}
      />
    </FormSheet>
  );
}
