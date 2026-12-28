import { goBackOr } from "@platform/mobile";
import { INSURANCE_MESSAGES } from "../../constants/insurance";
import RequireWrite from "../workspace/RequireWrite";
import EditPolicyLoader from "./EditPolicyLoader";
import PolicyFormSkeleton from "./PolicyFormSkeleton";

/** Edits an insurance policy. A viewer is told they can't, and the policy isn't fetched for them. */
export default function EditPolicyScreen({ id }: { id: string }) {
  return (
    <RequireWrite action={{ label: INSURANCE_MESSAGES.back, onPress: () => goBackOr("/insurance") }} body={INSURANCE_MESSAGES.notAllowedBody} heading={INSURANCE_MESSAGES.notAllowed} loading={<PolicyFormSkeleton />}>
      <EditPolicyLoader id={id} />
    </RequireWrite>
  );
}
