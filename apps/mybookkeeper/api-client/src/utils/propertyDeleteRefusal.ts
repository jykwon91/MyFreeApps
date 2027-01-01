import { PROPERTY_HAS_TAX_RECORDS_CODE } from "../constants/propertyDelete";
import type { PropertyDeleteRefusal } from "../types/property/property-delete-refusal";
import { errorDetail } from "./errorDetail";
import { httpStatus } from "./httpStatus";

/** The refusal to delete a property that is on the tax forms, or null for any other failure. */
export function propertyDeleteRefusal(error: unknown): PropertyDeleteRefusal | null {
  if (httpStatus(error) !== 409) return null;
  const detail = errorDetail(error) as { code?: unknown; transaction_count?: unknown; recompute_clears?: unknown } | null | undefined;
  if (detail?.code !== PROPERTY_HAS_TAX_RECORDS_CODE || typeof detail.transaction_count !== "number") return null;
  return { transactionCount: detail.transaction_count, recomputeClears: detail.recompute_clears === true };
}
