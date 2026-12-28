import { goBackOr } from "@platform/mobile";
import { INSURANCE_MESSAGES } from "../../constants/insurance";
import RequireWrite from "../workspace/RequireWrite";
import PolicyFormSkeleton from "./PolicyFormSkeleton";
import PolicyForm from "./PolicyForm";

export default function NewPolicyScreen() {
  return (
    <RequireWrite loading={<PolicyFormSkeleton />} action={{ label: INSURANCE_MESSAGES.back, onPress: () => goBackOr("/insurance") }} body={INSURANCE_MESSAGES.notAllowedBody} heading={INSURANCE_MESSAGES.notAllowed}>
      <PolicyForm />
    </RequireWrite>
  );
}
