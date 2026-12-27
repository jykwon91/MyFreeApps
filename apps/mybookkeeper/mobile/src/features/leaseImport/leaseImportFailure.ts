import { httpStatus } from "@mybookkeeper/api-client/utils/httpStatus";
import { isLeasePropertyNotFoundFailure } from "@mybookkeeper/api-client/utils/isLeasePropertyNotFoundFailure";
import { isListingPropertyMismatchFailure } from "@mybookkeeper/api-client/utils/isListingPropertyMismatchFailure";
import { LEASE_HOUSE_MESSAGES } from "../../constants/leaseHouse";
import { LEASE_IMPORT_MESSAGES as MESSAGES } from "../../constants/leaseImport";

/** Importing isn't safe to repeat blindly, so a lost answer or a broken server has to say so. Fixed words only. */
export function leaseImportFailure(error: unknown): string {
  if (isListingPropertyMismatchFailure(error)) return LEASE_HOUSE_MESSAGES.listingMismatch;
  if (isLeasePropertyNotFoundFailure(error)) return LEASE_HOUSE_MESSAGES.propertyNotFound;
  const status = httpStatus(error);
  if (status === 403) return MESSAGES.viewOnly;
  if (status === 404) return MESSAGES.goneTenant;
  if (status === 413) return MESSAGES.tooBig;
  if (status === 415) return MESSAGES.badFile;
  if (status === 503) return MESSAGES.storageDown;
  if (status === undefined || status >= 500) return MESSAGES.unsure;
  return MESSAGES.refused;
}
