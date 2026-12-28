import { FormSkeleton } from "@platform/mobile";
import { POLICY_FORM_SKELETON } from "../../constants/formSkeletons";
import { INSURANCE_MESSAGES } from "../../constants/insurance";

export default function PolicyFormSkeleton() {
  return <FormSkeleton fields={POLICY_FORM_SKELETON} label={INSURANCE_MESSAGES.loadingOne} testID="policy-form-skeleton" />;
}
