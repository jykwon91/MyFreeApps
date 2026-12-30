import { useGetApplicantByIdQuery } from "@mybookkeeper/api-client/store/applicantsApi";
import { LEASE_NOTES_MAX_LENGTH } from "@mybookkeeper/api-client/constants/leaseLabels";
import type { LeaseImportFormValues } from "@mybookkeeper/api-client/types/lease/lease-import-form-values";
import { EMPTY_LEASE_IMPORT_FORM, leaseImportProblems } from "@mybookkeeper/api-client/utils/leaseImportForm";
import { characterCount } from "@platform/core/utils/characterCount";
import { Banner, FieldError, FormField, KeyboardAwareScroll, LoadingButton, useDiscardPrompt, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text } from "react-native";
import { LEASE_HOUSE_MESSAGES } from "../../constants/leaseHouse";
import { LEASE_IMPORT_MESSAGES as MESSAGES, LEASE_IMPORT_PROBLEM_MESSAGES, notesLeft } from "../../constants/leaseImport";
import { LEASE_FILE_TYPES } from "../../constants/leases";
import OptionalDateField from "../shell/OptionalDateField";
import HeldFileButtons from "../uploads/HeldFileButtons";
import HeldFilesList from "../uploads/HeldFilesList";
import { useHeldFiles } from "../uploads/useHeldFiles";
import LeaseHouseField from "../leases/LeaseHouseField";
import { useLeaseHouseChoice } from "../leases/useLeaseHouseChoice";
import LeaseApplicantField from "./LeaseApplicantField";
import LeaseListingField from "./LeaseListingField";
import { useImportLease } from "./useImportLease";


/** Adds a lease that was signed outside the app: who signed it, its dates, and the files. */
export default function LeaseImportBody() {
  const { colors, spacing, fontSize } = useTheme();
  const [values, setValues] = useState<LeaseImportFormValues>(EMPTY_LEASE_IMPORT_FORM);
  const [hasTried, setHasTried] = useState(false);
  const [pickFailure, setPickFailure] = useState<string | null>(null);
  const held = useHeldFiles(setPickFailure);
  const { submit, isBusy, isLeaving, failure } = useImportLease();
  const { currentData: applicant, isFetching: isFindingApplicant } = useGetApplicantByIdQuery(values.applicantId, { skip: values.applicantId === "" });
  const house = useLeaseHouseChoice(values.applicantId === "" ? null : applicant?.inquiry_id);
  // Until the applicant is read, their inquiry's house isn't known, so asking for one would be asking too soon.
  const isResolvingHouse = isFindingApplicant || house.isResolving;
  const problems = leaseImportProblems({ ...values, propertyId: house.propertyId }, held.files.length);
  const needsHouse = !isResolvingHouse && problems.propertyId !== undefined;
  const isDirty = held.files.length > 0 || house.hasPicked || values.applicantId !== "" || values.listingId !== "" || values.startsOn !== "" || values.endsOn !== "" || values.notes !== "";
  const banner = failure ?? pickFailure;
  const locked = isBusy || isLeaving;
  const problemFor = (field: keyof typeof problems) => (hasTried && problems[field] ? LEASE_IMPORT_PROBLEM_MESSAGES[field] : undefined);

  useDiscardPrompt(isDirty && !isLeaving, isBusy);

  function edit<Field extends keyof LeaseImportFormValues>(field: Field, value: LeaseImportFormValues[Field]): void {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function importLease(): void {
    setHasTried(true);
    if (Object.keys(problems).length > 0) return;
    void submit({ ...values, propertyId: house.propertyId }, held.files);
  }

  return (
    <KeyboardAwareScroll contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg }} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" testID="lease-import">
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MESSAGES.intro}</Text>
      {banner ? <Banner message={banner} /> : null}
      <LeaseApplicantField
        disabled={locked}
        error={problemFor("applicantId")}
        onChange={(applicantId) => {
          // A house picked for the last applicant isn't theirs.
          house.clearPick();
          edit("applicantId", applicantId);
        }}
        value={values.applicantId}
      />
      <LeaseHouseField
        disabled={locked}
        error={hasTried && needsHouse ? LEASE_HOUSE_MESSAGES.required : undefined}
        isLoading={isResolvingHouse}
        isPrefilled={house.isPrefilled}
        onChange={house.pick}
        value={house.propertyId}
      />
      <LeaseListingField disabled={locked} onChange={(listingId) => edit("listingId", listingId)} value={values.listingId} />
      <OptionalDateField disabled={locked} error={problemFor("startsOn")} label={MESSAGES.startsOn} required onChange={(iso) => edit("startsOn", iso ?? "")} startsAt={new Date()} value={values.startsOn || null} />
      <OptionalDateField disabled={locked} error={problemFor("endsOn")} label={MESSAGES.endsOn} onChange={(iso) => edit("endsOn", iso ?? "")} startsAt={new Date()} value={values.endsOn || null} />
      <FormField
        editable={!locked}
        error={problemFor("notes")}
        label={MESSAGES.notes}
        counter={characterCount(values.notes, LEASE_NOTES_MAX_LENGTH)}
        maxLength={LEASE_NOTES_MAX_LENGTH}
        multiline
        onChangeText={(text) => edit("notes", text)}
        placeholder={MESSAGES.notesPlaceholder}
        value={values.notes}
      />
      <Text style={{ fontSize: fontSize.xs, color: values.notes.length > LEASE_NOTES_MAX_LENGTH ? colors.destructiveText : colors.mutedForeground, marginTop: -spacing.md }}>
        {notesLeft(LEASE_NOTES_MAX_LENGTH - values.notes.length)}
      </Text>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {MESSAGES.files}
      </Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MESSAGES.filesHint}</Text>
      <HeldFilesList emptyText={MESSAGES.noFiles} files={held.files} firstFileNote={MESSAGES.signedLeaseTag} isDisabled={locked} onRemove={held.drop} />
      <FieldError message={problemFor("files")} name={MESSAGES.files} />
      <HeldFileButtons
        file={null}
        fileTypes={LEASE_FILE_TYPES}
        isDisabled={locked}
        isPicking={held.isPicking}
        problem={problemFor("files")}
        onPick={(from) => void held.pick(from)}
        photoName={MESSAGES.photoName}
        takePhotoLabel={MESSAGES.takePhoto}
      />
      <LoadingButton disabled={locked || held.isPicking || isResolvingHouse} isLoading={isBusy} loadingText={MESSAGES.submitting} onPress={importLease}>
        {MESSAGES.submit}
      </LoadingButton>
    </KeyboardAwareScroll>
  );
}
