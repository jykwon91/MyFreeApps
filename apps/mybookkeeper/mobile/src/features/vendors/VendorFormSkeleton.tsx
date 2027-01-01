import { FormSkeleton } from "@platform/mobile";
import { VENDOR_FORM_SKELETON } from "../../constants/formSkeletons";
import { VENDOR_MESSAGES } from "../../constants/vendors";

export default function VendorFormSkeleton() {
  return <FormSkeleton fields={VENDOR_FORM_SKELETON} label={VENDOR_MESSAGES.loadingOne} testID="vendor-form-skeleton" />;
}
