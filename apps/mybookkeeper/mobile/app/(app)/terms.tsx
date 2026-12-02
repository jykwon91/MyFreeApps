import { TERMS_OF_SERVICE } from "@mybookkeeper/api-client/constants/legal/termsOfService";
import LegalRoute from "../../src/features/legal/LegalRoute";

export default function TermsRoute() {
  return <LegalRoute id="terms" document={TERMS_OF_SERVICE} />;
}
