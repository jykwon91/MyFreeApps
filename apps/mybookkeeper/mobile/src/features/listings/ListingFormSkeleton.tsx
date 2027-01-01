import { FormSkeleton } from "@platform/mobile";
import { LISTING_FORM_SKELETON } from "../../constants/formSkeletons";
import { LISTING_MESSAGES } from "../../constants/listings";

export default function ListingFormSkeleton() {
  return <FormSkeleton fields={LISTING_FORM_SKELETON} label={LISTING_MESSAGES.loadingOne} testID="listing-form-skeleton" />;
}
