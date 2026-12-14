import type { OutreachDraftKind } from "./outreach-draft-kind";

/** Body of `POST /people/{id}/draft`. With neither id, the person's own application is the role. */
export interface OutreachDraftRequest {
  kind: OutreachDraftKind;
  application_id?: string;
  discovered_job_id?: string;
}
