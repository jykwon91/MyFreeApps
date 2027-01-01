import type { InsurancePolicyDetail } from "@mybookkeeper/api-client/types/insurance/insurance-policy-detail";
import type { ChannelListing } from "@mybookkeeper/api-client/types/listing/channel-listing";
import type { Mortgage } from "@mybookkeeper/api-client/types/mortgage/mortgage";
import type { Property } from "@mybookkeeper/api-client/types/property/property";
import type { VendorResponse } from "@mybookkeeper/api-client/types/vendor/vendor-response";

const WHEN = "2026-01-01T12:00:00Z";

export function aVendor(overrides: Partial<VendorResponse> = {}): VendorResponse {
  return {
    id: "v1", organization_id: "o1", user_id: "u1", name: "Acme Plumbing", category: "plumber",
    phone: null, email: null, address: null, hourly_rate: null, flat_rate_notes: null, preferred: false, notes: null,
    last_used_at: null, created_at: WHEN, updated_at: WHEN,
    ...overrides,
  };
}

/** A property that has not been classified yet, with no purchase price: the shape its form skeleton draws. */
export function aProperty(overrides: Partial<Property> = {}): Property {
  return {
    id: "p1", name: "Maple House", address: "1 Maple St, Austin, TX 78701", classification: "unclassified", type: null,
    is_active: true, purchase_price: null, land_value: null, date_placed_in_service: null, rented_since: null,
    activity_periods: [], created_at: WHEN,
    ...overrides,
  };
}

export function aMortgage(overrides: Partial<Mortgage> = {}): Mortgage {
  return {
    id: "m1", user_id: "u1", organization_id: "o1", property_id: "p1", property_name: "Maple House", source_document_id: null,
    lender: "Chase", account_number: null, current_balance_cents: null, statement_date: null, original_principal_cents: null,
    interest_rate: "7.125", rate_type: "fixed", fixed_until: null, maturity_date: null, term_months: null,
    monthly_principal_cents: null, monthly_interest_cents: null, monthly_escrow_cents: null, notes: null,
    created_at: WHEN, updated_at: WHEN,
    ...overrides,
  };
}

export function aPolicyDetail(overrides: Partial<InsurancePolicyDetail> = {}): InsurancePolicyDetail {
  return {
    id: "pol1", user_id: "u1", organization_id: "o1", property_id: "p1", property_name: "Maple House", source_document_id: null,
    policy_name: "Landlord policy", carrier: null, policy_number: null, effective_date: null, expiration_date: null,
    coverage_amount_cents: null, premium_cents: null, premium_frequency: null, fees_and_taxes_cents: null,
    deductible_cents: null, wind_hail_deductible_pct: null, annual_premium_cents: null, annual_total_cents: null,
    notes: null, created_at: WHEN, updated_at: WHEN, attachments: [],
    ...overrides,
  };
}

/** A link to a channel that offers calendar import and export, so its form shows the outbound URL. */
export function aChannelListing(overrides: Partial<ChannelListing> = {}): ChannelListing {
  return {
    id: "cl1", listing_id: "l1", channel_id: "c1",
    channel: { id: "c1", name: "Airbnb", supports_ical_export: true, supports_ical_import: true, created_at: WHEN },
    external_url: "https://example.com/rooms/1", external_id: null, ical_import_url: null, last_imported_at: null,
    last_import_error: null, ical_export_token: "t", ical_export_url: "https://example.com/ical/t.ics",
    created_at: WHEN, updated_at: WHEN,
    ...overrides,
  };
}
