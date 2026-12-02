import { TERMS_OF_SERVICE } from "@mybookkeeper/api-client/constants/legal/termsOfService";
import LegalDocumentPage from "@/app/features/legal/LegalDocumentPage";

export default function TermsOfService() {
  return <LegalDocumentPage document={TERMS_OF_SERVICE} />;
}
