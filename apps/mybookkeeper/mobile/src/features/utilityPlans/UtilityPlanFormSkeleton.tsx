import { FormSkeleton } from "@platform/mobile";
import { UTILITY_PLAN_FORM_SKELETON } from "../../constants/formSkeletons";
import { UTILITY_PLAN_MESSAGES } from "../../constants/utilityPlans";

export default function UtilityPlanFormSkeleton() {
  return <FormSkeleton fields={UTILITY_PLAN_FORM_SKELETON} label={UTILITY_PLAN_MESSAGES.loadingOne} testID="utility-plan-form-skeleton" />;
}
