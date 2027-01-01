import { FormSkeleton } from "@platform/mobile";
import { PROPERTY_FORM_SKELETON } from "../../constants/formSkeletons";
import { PROPERTY_MESSAGES } from "../../constants/properties";

export default function PropertyFormSkeleton() {
  return <FormSkeleton fields={PROPERTY_FORM_SKELETON} label={PROPERTY_MESSAGES.loadingOne} testID="property-form-skeleton" />;
}
