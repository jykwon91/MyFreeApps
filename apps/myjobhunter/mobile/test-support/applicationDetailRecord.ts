import type { ApplicationDetail } from "@myjobhunter/api-client/types/application-detail";
import { applicationRecord } from "./applicationRecord";

/** An application as GET /applications/{id} returns it, with its timeline. */
export function applicationDetailRecord(overrides: Partial<ApplicationDetail> & Pick<ApplicationDetail, "id">): ApplicationDetail {
  const { events = [], ...application } = overrides;
  return { ...applicationRecord({ company_name: null, latest_status: null, ...application }), events };
}
