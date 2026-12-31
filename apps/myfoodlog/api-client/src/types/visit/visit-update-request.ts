/** Body of PATCH /visits/{id}: only the fields sent change, and a field sent as null is cleared. */
export interface VisitUpdateRequest {
  would_return?: boolean | null;
  notes?: string | null;
}
