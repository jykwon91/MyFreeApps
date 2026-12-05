import { APPLICANT_ALTERNATE_EMAIL_MESSAGES as ALTERNATE } from "@mybookkeeper/api-client/constants/applicantAlternateEmail";
import { APPLICANT_CONTACT_EMAIL_MESSAGES as EMAIL } from "@mybookkeeper/api-client/constants/applicantContactEmail";
import { APPLICANT_CONTACT_PHONE_MESSAGES as PHONE } from "@mybookkeeper/api-client/constants/applicantContactPhone";
import {
  useUpdateApplicantAlternateEmailMutation,
  useUpdateApplicantContactEmailMutation,
  useUpdateApplicantContactPhoneMutation,
} from "@mybookkeeper/api-client/store/applicantsApi";
import { FIELD_PRESETS, LoadingButton, useDiscardPrompt, useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import InquiryContact from "../inquiries/InquiryContact";
import ApplicantContactFieldForm from "./ApplicantContactFieldForm";

type ContactField = "email" | "alternate" | "phone";

interface ApplicantContactProps {
  applicantId: string;
  name: string;
  email: string | null;
  alternateEmail: string | null;
  phone: string | null;
  canWrite: boolean;
}

/**
 * Call and email buttons, plus a way to add, change or remove the email, the
 * alternate email and the phone. Only shown once the private details are revealed, so they stay
 * hidden until the host asks for them.
 */
export default function ApplicantContact({ applicantId, name, email, alternateEmail, phone, canWrite }: ApplicantContactProps) {
  const { spacing } = useTheme();
  const [updateEmail, { isLoading: isSavingEmail }] = useUpdateApplicantContactEmailMutation();
  const [updateAlternate, { isLoading: isSavingAlternate }] = useUpdateApplicantAlternateEmailMutation();
  const [updatePhone, { isLoading: isSavingPhone }] = useUpdateApplicantContactPhoneMutation();
  // The revealed details aren't fetched again after a save, so what's saved lives here.
  const [savedEmail, setSavedEmail] = useState(email);
  const [savedAlternate, setSavedAlternate] = useState(alternateEmail);
  const [savedPhone, setSavedPhone] = useState(phone);
  const [editing, setEditing] = useState<ContactField | null>(null);
  const [draft, setDraft] = useState("");

  const savedValues: Record<ContactField, string | null> = { email: savedEmail, alternate: savedAlternate, phone: savedPhone };
  const savedValue = savedValues[editing ?? "email"];
  // Only a changed value is worth asking about; opening the editor and backing out is free.
  useDiscardPrompt(editing !== null && draft.trim() !== (savedValue ?? ""), isSavingEmail || isSavingAlternate || isSavingPhone);

  function startEditing(field: ContactField): void {
    setDraft(savedValues[field] ?? "");
    setEditing(field);
  }

  if (editing === "email") {
    return (
      <ApplicantContactFieldForm
        draft={draft}
        onChangeDraft={setDraft}
        isSaving={isSavingEmail}
        messages={EMAIL}
        onCancel={() => setEditing(null)}
        onSaved={(next) => {
          setSavedEmail(next);
          setEditing(null);
        }}
        preset={FIELD_PRESETS.otherEmail}
        save={async (next) => {
          await updateEmail({ applicantId, data: { contact_email: next } }).unwrap();
        }}
      />
    );
  }

  if (editing === "alternate") {
    return (
      <ApplicantContactFieldForm
        draft={draft}
        onChangeDraft={setDraft}
        isSaving={isSavingAlternate}
        messages={ALTERNATE}
        onCancel={() => setEditing(null)}
        onSaved={(next) => {
          setSavedAlternate(next);
          setEditing(null);
        }}
        preset={FIELD_PRESETS.otherEmail}
        save={async (next) => {
          await updateAlternate({ applicantId, data: { alternate_contact_email: next } }).unwrap();
        }}
      />
    );
  }

  if (editing === "phone") {
    return (
      <ApplicantContactFieldForm
        draft={draft}
        onChangeDraft={setDraft}
        isSaving={isSavingPhone}
        messages={PHONE}
        onCancel={() => setEditing(null)}
        onSaved={(next) => {
          setSavedPhone(next);
          setEditing(null);
        }}
        preset={FIELD_PRESETS.otherPhone}
        save={async (next) => {
          await updatePhone({ applicantId, data: { contact_phone: next } }).unwrap();
        }}
      />
    );
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <InquiryContact alternateEmail={savedAlternate} email={savedEmail} name={name} phone={savedPhone} />
      {canWrite ? (
        <>
          <LoadingButton onPress={() => startEditing("email")} variant="ghost">
            {savedEmail ? EMAIL.change : EMAIL.add}
          </LoadingButton>
          <LoadingButton onPress={() => startEditing("alternate")} variant="ghost">
            {savedAlternate ? ALTERNATE.change : ALTERNATE.add}
          </LoadingButton>
          <LoadingButton onPress={() => startEditing("phone")} variant="ghost">
            {savedPhone ? PHONE.change : PHONE.add}
          </LoadingButton>
        </>
      ) : null}
    </View>
  );
}
