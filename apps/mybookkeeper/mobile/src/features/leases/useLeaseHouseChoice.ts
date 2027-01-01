import { useInquiryPropertyId } from "@mybookkeeper/api-client/hooks/useInquiryPropertyId";
import { useState } from "react";

/**
 * The house a new lease goes on: the one picked, else the house of the listing the applicant inquired about.
 * `propertyId` is "" while neither exists, and `isResolving` while the inquiry's house is still being looked up.
 */
export function useLeaseHouseChoice(inquiryId: string | null | undefined) {
  const [picked, setPicked] = useState<string | null>(null);
  const inquiry = useInquiryPropertyId(inquiryId);
  return {
    propertyId: picked ?? inquiry.propertyId ?? "",
    isPrefilled: picked === null && Boolean(inquiry.propertyId),
    isResolving: inquiry.isResolving,
    hasPicked: picked !== null,
    pick: setPicked,
    clearPick: () => setPicked(null),
  };
}
