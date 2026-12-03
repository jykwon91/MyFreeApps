import { APPLICANT_CONTACT_PHONE_MESSAGES } from "@mybookkeeper/api-client/constants/applicantContactPhone";
import { useUpdateApplicantContactPhoneMutation } from "@mybookkeeper/api-client/store/applicantsApi";
import ApplicantContactFieldEditor from "./ApplicantContactFieldEditor";

export interface ApplicantContactPhoneEditorProps {
  applicantId: string;
  phone: string | null;
  canWrite: boolean;
}

/** The tenant's phone number, with a way to add, change or remove it. */
export default function ApplicantContactPhoneEditor({ applicantId, phone, canWrite }: ApplicantContactPhoneEditorProps) {
  const [updatePhone, { isLoading }] = useUpdateApplicantContactPhoneMutation();

  async function save(next: string | null): Promise<string | null> {
    await updatePhone({ applicantId, data: { contact_phone: next } }).unwrap();
    return next;
  }

  return (
    <ApplicantContactFieldEditor
      value={phone}
      canWrite={canWrite}
      messages={APPLICANT_CONTACT_PHONE_MESSAGES}
      inputType="tel"
      href={(value) => `tel:${value}`}
      isSaving={isLoading}
      onSave={save}
      data-testid="sensitive-contact-phone"
    />
  );
}
