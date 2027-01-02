import type { VisitUpdateRequest } from "./visit-update-request";

export interface UpdateVisitArgs {
  visitId: string;
  changes: VisitUpdateRequest;
}
