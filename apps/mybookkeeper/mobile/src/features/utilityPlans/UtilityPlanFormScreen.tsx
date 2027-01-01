import { UTILITY_PLAN_FORM_MESSAGES as MESSAGES } from "../../constants/utilityPlanForm";
import RequireWrite from "../workspace/RequireWrite";
import UtilityPlanFormSkeleton from "./UtilityPlanFormSkeleton";
import UtilityPlanForm from "./UtilityPlanForm";

export default function UtilityPlanFormScreen() {
  return (
    <RequireWrite loading={<UtilityPlanFormSkeleton />} body={MESSAGES.viewOnlyBody} heading={MESSAGES.viewOnlyHeading}>
      <UtilityPlanForm original={null} />
    </RequireWrite>
  );
}
