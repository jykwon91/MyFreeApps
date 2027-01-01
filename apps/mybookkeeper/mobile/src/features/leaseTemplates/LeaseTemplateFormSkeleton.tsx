import { FormSkeleton } from "@platform/mobile";
import { LEASE_TEMPLATE_FORM_SKELETON } from "../../constants/formSkeletons";
import { LEASE_TEMPLATE_MESSAGES } from "../../constants/leaseTemplates";

export default function LeaseTemplateFormSkeleton() {
  return <FormSkeleton fields={LEASE_TEMPLATE_FORM_SKELETON} label={LEASE_TEMPLATE_MESSAGES.loadingOne} testID="lease-template-form-skeleton" />;
}
