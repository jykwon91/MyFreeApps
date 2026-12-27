import { INQUIRY_FORM_LABELS as LABELS } from "@mybookkeeper/api-client/constants/inquiryForm";
import { INQUIRY_CREATE_MESSAGES as MESSAGES } from "../../constants/inquiryCreate";
import { PICKER_LOAD_MESSAGES } from "../../constants/pickerLoad";
import type { InquiryListingFieldProps } from "../../types/InquiryListingFieldProps";
import PagedChoiceField from "../shell/PagedChoiceField";
import { useListingChoices } from "../listings/useListingChoices";

/** Which listing they asked about, if any. Linking is optional, so a failure to load doesn't block adding. */
export default function InquiryListingField({ value, onChange, disabled }: InquiryListingFieldProps) {
  const choices = useListingChoices();
  return (
    <PagedChoiceField
      choices={choices}
      disabled={disabled}
      failedMessage={MESSAGES.listingsFailed}
      label={LABELS.listing}
      loadingLabel={MESSAGES.loadingListings}
      loadingMoreLabel={PICKER_LOAD_MESSAGES.loadingMoreListings}
      noneLabel={LABELS.noListing}
      onChange={onChange}
      showMoreLabel={MESSAGES.showMoreListings}
      value={value}
    />
  );
}
