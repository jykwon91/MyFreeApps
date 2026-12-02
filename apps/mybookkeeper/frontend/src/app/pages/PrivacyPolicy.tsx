import { PRIVACY_POLICY } from "@mybookkeeper/api-client/constants/legal/privacyPolicy";
import LegalDocumentPage from "@/app/features/legal/LegalDocumentPage";

export default function PrivacyPolicy() {
  return <LegalDocumentPage document={PRIVACY_POLICY} />;
}
