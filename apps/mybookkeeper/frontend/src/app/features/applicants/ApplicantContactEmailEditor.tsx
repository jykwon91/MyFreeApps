import { APPLICANT_CONTACT_EMAIL_MESSAGES } from "@mybookkeeper/api-client/constants/applicantContactEmail";
import { useUpdateApplicantContactEmailMutation } from "@mybookkeeper/api-client/store/applicantsApi";
import ApplicantContactFieldEditor from "./ApplicantContactFieldEditor";

export interface ApplicantContactEmailEditorProps {
  applicantId: string;
  email: string | null;
  canWrite: boolean;
}

/** The tenant's email, with a way to add, change or remove it. */
export default function ApplicantContactEmailEditor({ applicantId, email, canWrite }: ApplicantContactEmailEditorProps) {
  const [updateEmail, { isLoading }] = useUpdateApplicantContactEmailMutation();

  async function save(next: string | null): Promise<string | null> {
    await updateEmail({ applicantId, data: { contact_email: next } }).unwrap();
    return next;
  }

  return (
    <ApplicantContactFieldEditor
      value={email}
      canWrite={canWrite}
      messages={APPLICANT_CONTACT_EMAIL_MESSAGES}
      inputType="email"
      href={(value) => `mailto:${encodeURIComponent(value)}`}
      isSaving={isLoading}
      onSave={save}
      data-testid="sensitive-contact-email"
    />
  );
}
