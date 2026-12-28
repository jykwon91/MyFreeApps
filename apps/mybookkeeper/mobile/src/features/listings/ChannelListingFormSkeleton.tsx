import { FormSkeleton } from "@platform/mobile";
import { CHANNEL_LISTING_FORM_SKELETON } from "../../constants/formSkeletons";
import { LISTING_MESSAGES } from "../../constants/listings";

export default function ChannelListingFormSkeleton() {
  return <FormSkeleton fields={CHANNEL_LISTING_FORM_SKELETON} label={LISTING_MESSAGES.loadingOne} testID="channel-listing-form-skeleton" />;
}
