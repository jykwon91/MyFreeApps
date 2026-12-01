import type { APIRequestContext } from "@playwright/test";
import type { SeedVendorPayload } from "./seed-vendor-payload";

interface TransactionInput {
  vendor?: string;
  amount: string;
  transaction_type: "income" | "expense";
  category: string;
  sub_category?: string;
  transaction_date: string;
  property_id?: string;
  tax_relevant?: boolean;
  transaction_scope?: "rental" | "business" | "personal";
}

interface PropertyInput {
  name: string;
  address?: string;
  type?: "short_term" | "long_term";
  classification?: "investment" | "primary_residence" | "second_home" | "unclassified";
}

interface CreatedRecord {
  id: string;
  [key: string]: unknown;
}

export async function createTransaction(
  api: APIRequestContext,
  overrides: Partial<TransactionInput> = {},
): Promise<CreatedRecord> {
  const defaults: TransactionInput = {
    vendor: "E2E Test Vendor",
    amount: "100.00",
    transaction_type: "expense",
    category: "maintenance",
    transaction_date: "2025-01-15",
    tax_relevant: false,
  };
  const res = await api.post("/transactions", { data: { ...defaults, ...overrides } });
  if (!res.ok()) throw new Error(`createTransaction failed: ${res.status()} ${await res.text()}`);
  return res.json();
}

/** New transactions start pending, and totals only count approved ones. */
export async function createApprovedTransaction(
  api: APIRequestContext,
  overrides: Partial<TransactionInput> = {},
): Promise<CreatedRecord> {
  const created = await createTransaction(api, overrides);
  const res = await api.patch(`/transactions/${created.id}`, { data: { status: "approved" } });
  if (!res.ok()) {
    await deleteTransaction(api, created.id);
    throw new Error(`approving transaction failed: ${res.status()} ${await res.text()}`);
  }
  return created;
}

export async function createProperty(
  api: APIRequestContext,
  overrides: Partial<PropertyInput> = {},
): Promise<CreatedRecord> {
  const defaults: PropertyInput = {
    name: "E2E Test Property",
    address: "123 Test St, Austin, TX 78701",
    type: "short_term",
  };
  const res = await api.post("/properties", { data: { ...defaults, ...overrides } });
  if (!res.ok()) throw new Error(`createProperty failed: ${res.status()} ${await res.text()}`);
  return res.json();
}

// A failed request resolves rather than throws, so the status is what tells a
// cleanup that left its data behind from one that worked.
export async function deleteTransaction(api: APIRequestContext, id: string): Promise<void> {
  const res = await api.delete(`/transactions/${id}`);
  if (!res.ok()) throw new Error(`deleteTransaction failed: ${res.status()} ${await res.text()}`);
}

export async function deleteProperty(api: APIRequestContext, id: string): Promise<void> {
  const res = await api.delete(`/properties/${id}`);
  if (!res.ok()) throw new Error(`deleteProperty failed: ${res.status()} ${await res.text()}`);
}

/** Test-only hard delete: the app's own delete only marks a listing deleted. */
export async function deleteListing(api: APIRequestContext, id: string): Promise<void> {
  const res = await api.delete(`/test/listings/${id}`);
  if (!res.ok()) throw new Error(`deleteListing failed: ${res.status()} ${await res.text()}`);
}

/** Test-only route: the app itself has no way to delete a 1099 source. */
export async function deleteReconciliationSource(api: APIRequestContext, id: string): Promise<void> {
  const res = await api.delete(`/test/reconciliation-sources/${id}`);
  if (!res.ok()) throw new Error(`deleteReconciliationSource failed: ${res.status()} ${await res.text()}`);
}

export async function seedVendor(api: APIRequestContext, payload: SeedVendorPayload): Promise<string> {
  const res = await api.post("/test/seed-vendor", { data: payload });
  if (!res.ok()) throw new Error(`seedVendor failed: ${res.status()} ${await res.text()}`);
  return ((await res.json()) as { id: string }).id;
}

export async function deleteVendor(api: APIRequestContext, id: string): Promise<void> {
  const res = await api.delete(`/test/vendors/${id}`);
  if (!res.ok()) throw new Error(`deleteVendor failed: ${res.status()} ${await res.text()}`);
}
