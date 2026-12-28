import { FormSkeleton } from "@platform/mobile";
import { MORTGAGE_FORM_SKELETON } from "../../constants/formSkeletons";
import { MORTGAGE_MESSAGES } from "../../constants/mortgages";

export default function MortgageFormSkeleton() {
  return <FormSkeleton fields={MORTGAGE_FORM_SKELETON} label={MORTGAGE_MESSAGES.loadingOne} testID="mortgage-form-skeleton" />;
}
