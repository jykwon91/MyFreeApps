import type { PropertyDeleteRefusal } from "../types/property/property-delete-refusal";

/** Matches the backend's `core/property_delete_constants.py`. */
export const PROPERTY_HAS_TAX_RECORDS_CODE = "property_has_tax_records";

/** What the website and the phone ask before deleting a property. */
export const DELETE_PROPERTY_BODY =
  "This also permanently deletes its listings and their photos, tenant and lease records, mortgages, insurance policies and utility plans. Documents and signed leases stay, but won't be linked to this property anymore. A property with transactions or figures on a tax form can't be deleted.";

export function cantDeletePropertyTitle(name: string): string {
  return `I can't delete ${name}`;
}

/** A refusal with no transactions means the property has figures on a tax form. */
export function cantDeletePropertyReason(refusal: PropertyDeleteRefusal, isActive: boolean): string {
  const { transactionCount, recomputeClears } = refusal;
  const count = transactionCount === 1 ? "1 transaction" : `${transactionCount} transactions`;
  let reason = `It has ${count}. Deleting it would take that rent and those costs off your tax forms.`;
  if (!transactionCount) {
    reason = "It has figures on a tax form. Deleting it would take them off.";
    if (recomputeClears) {
      reason += " If you've moved or removed its records, recalculate the tax return and try again.";
    }
  }
  const next = isActive
    ? "Deactivate it instead: it stays on your tax forms and in your history."
    : "It's already deactivated, and stays on your tax forms and in your history.";
  return `${reason} ${next}`;
}
