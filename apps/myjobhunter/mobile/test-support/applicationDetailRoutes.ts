import type { ApplicationDetail } from "@myjobhunter/api-client/types/application-detail";
import type { ApplicationEvent } from "@myjobhunter/api-client/types/application-event";
import type { Document } from "@myjobhunter/api-client/types/document/document";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { companyRecord } from "./companyRecord";
import type { FakeReply } from "@platform/mobile/test-support/types/FakeReply";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";

const ok = (data: unknown): FakeRoute => () => ({ status: 200, data }) satisfies FakeReply;

/**
 * What the server answers for one application's screen: the application, its company,
 * its timeline, its documents, the people at the company, the profile's schools (none) and no imported LinkedIn connections. Spread first, so a test's own routes override these.
 */
export function applicationDetailRoutes(
  application: ApplicationDetail,
  {
    events = application.events,
    documents = [],
    people = [],
  }: { events?: readonly ApplicationEvent[]; documents?: readonly Document[]; people?: readonly Person[] } = {},
): Record<string, FakeRoute> {
  return {
    [`GET /applications/${application.id}`]: ok(application),
    [`GET /applications/${application.id}/events`]: ok({ items: events, total: events.length }),
    [`GET /companies/${application.company_id}`]: ok(companyRecord({ id: application.company_id, name: "Stripe" })),
    "GET /documents": ok({ items: documents, total: documents.length }),
    "GET /education": ok({ items: [], total: 0 }),
    "GET /linkedin-connections/summary": ok({ count: 0, imported_at: null }),
    "GET /people": ok({ items: people, total: people.length }),
  };
}
