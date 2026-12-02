import { PRIVACY_POLICY } from "@mybookkeeper/api-client/constants/legal/privacyPolicy";
import LegalDocumentPage from "@/app/features/legal/LegalDocumentPage";

export const PRIVACY_LAST_UPDATED = PRIVACY_POLICY.lastUpdated;

export default function PrivacyPolicy() {
  return <LegalDocumentPage document={PRIVACY_POLICY} />;
}
