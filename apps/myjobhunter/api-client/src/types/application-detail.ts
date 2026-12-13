import type { Application } from "./application";
import type { ApplicationEvent } from "./application-event";

/**
 * GET /applications/{id}: the application with its timeline (newest first).
 * Mirrors `ApplicationDetailResponse` in
 * apps/myjobhunter/backend/app/schemas/application/application_detail_response.py.
 *
 * The response also carries `contacts`, for installed phone builds only; people
 * come from `/people` here.
 */
export interface ApplicationDetail extends Application {
  events: ApplicationEvent[];
}
