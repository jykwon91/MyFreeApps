import { PRIVACY_POLICY } from "@mybookkeeper/api-client/constants/legal/privacyPolicy";
import LegalRoute from "../../src/features/legal/LegalRoute";

export default function PrivacyRoute() {
  return <LegalRoute document={PRIVACY_POLICY} />;
}
