import { APPLICANT_ALTERNATE_EMAIL_MESSAGES } from "@mybookkeeper/api-client/constants/applicantAlternateEmail";
import { useUpdateApplicantAlternateEmailMutation } from "@mybookkeeper/api-client/store/applicantsApi";
import ApplicantContactFieldEditor from "./ApplicantContactFieldEditor";

export interface ApplicantAlternateEmailEditorProps {
  applicantId: string;
  email: string | null;
  canWrite: boolean;
}

/** A second address for the tenant's rent reminders and receipts, if they have one. */
export default function ApplicantAlternateEmailEditor({ applicantId, email, canWrite }: ApplicantAlternateEmailEditorProps) {
  const [updateEmail, { isLoading }] = useUpdateApplicantAlternateEmailMutation();

  async function save(next: string | null): Promise<string | null> {
    await updateEmail({ applicantId, data: { alternate_contact_email: next } }).unwrap();
    return next;
  }

  return (
    <ApplicantContactFieldEditor
      value={email}
      canWrite={canWrite}
      messages={APPLICANT_ALTERNATE_EMAIL_MESSAGES}
      inputType="email"
      href={(value) => `mailto:${encodeURIComponent(value)}`}
      isSaving={isLoading}
      onSave={save}
      data-testid="sensitive-alternate-email"
    />
  );
}
