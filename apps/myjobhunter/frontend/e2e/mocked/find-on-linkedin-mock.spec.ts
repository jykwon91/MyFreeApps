/**
 * No-backend E2E for "Find on LinkedIn": the searches on a company and an application, and the
 * Discovery card's People button (link the company, then save who you find in the drawer). LinkedIn
 * itself is stubbed, and only a click on a search may reach it.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubSignedInShell } from "@platform/ui/test-support/mockSession";
import { mockApplication, mockCompany } from "./fixtures/mockData";

const APPLICATION = mockApplication();
const COMPANY = mockCompany();
const JOB_ID = "job-1";
const TIMESTAMP = "2026-11-01T00:00:00+00:00";
const SEARCH = "https://www.linkedin.com/search/results/people/?keywords=";

const POSTING = {
  id: JOB_ID,
  source: "jsearch",
  source_publisher: null,
  source_url: null,
  title: "Backend Engineer",
  company_name: COMPANY.name,
  location: "Remote",
  remote_type: "remote",
  description: null,
  posted_at: null,
  discovered_at: TIMESTAMP,
  salary_min: null,
  salary_max: null,
  salary_currency: "USD",
  salary_period: null,
  score: null,
  score_reason: null,
  scored_at: null,
  dismissed_at: null,
  dismissed_reason: null,
  saved_at: TIMESTAMP,
  promoted_application_id: null,
  verdict: null,
  discovery_source_id: null,
  known_connections_count: 0,
};

interface Stub {
  /** Every request for linkedin.com, from any tab. */
  linkedIn: string[];
  linked: string[];
  posted: unknown[];
}

async function stubApp(page: Page): Promise<Stub> {
  const stub: Stub = { linkedIn: [], linked: [], posted: [] };
  let people: Person[] = [];
  await page.context().route(/^https:\/\/www\.linkedin\.com\//, (route) => {
    stub.linkedIn.push(route.request().url());
    return route.fulfill({ contentType: "text/html", body: "<title>LinkedIn stub</title>" });
  });
  await stubSignedInShell(page);
  await page.route(/\/api\/education(\?|$)/, (route) =>
    route.fulfill(json({ items: [{ id: "edu-1", school: "State University" }], total: 1 })),
  );
  await page.route(new RegExp(`/api/applications/${APPLICATION.id}$`), (route) =>
    route.fulfill(json({ ...APPLICATION, events: [], contacts: [] })),
  );
  await page.route(new RegExp(`/api/applications/${APPLICATION.id}/events`), (route) => route.fulfill(json({ items: [], total: 0 })));
  await page.route(/\/api\/documents(\?|$)/, (route) => route.fulfill(json({ items: [], total: 0 })));
  await page.route(/\/api\/applications(\?|$)/, (route) => route.fulfill(json({ items: [], total: 0 })));
  await page.route(new RegExp(`/api/companies/${COMPANY.id}$`), (route) => route.fulfill(json(COMPANY)));
  await page.route(/\/api\/discover\/sources/, (route) => route.fulfill(json([])));
  await page.route(/\/api\/discover(\?|$)/, (route) =>
    route.fulfill(json({ items: [POSTING], total: 1, has_more: false, state: "saved", scored_count: 0, total_count: 1 })),
  );
  await page.route(new RegExp(`/api/discover/jobs/${JOB_ID}/company$`), (route) => {
    stub.linked.push(route.request().method());
    return route.fulfill(json(COMPANY));
  });
  await page.route(/\/api\/people(\?|$)/, (route) => {
    const request = route.request();
    if (request.method() === "GET") return route.fulfill(json({ items: people, total: people.length }));
    const body = request.postDataJSON() as Partial<Person>;
    stub.posted.push(body);
    const created: Person = {
      id: "p-1",
      user_id: APPLICATION.user_id,
      company_id: COMPANY.id,
      company_name: COMPANY.name,
      application_id: null,
      name: null,
      title: null,
      email: null,
      linkedin_url: null,
      role: null,
      notes: null, connection_note: null, follow_up_message: null,
      status: "to_contact",
      status_changed_at: null,
      next_follow_up_on: null,
      follow_up_due: false,
      is_first_degree: false,
      created_at: TIMESTAMP,
      updated_at: TIMESTAMP,
      ...body,
    };
    people = [created];
    return route.fulfill(json(created, 201));
  });
  return stub;
}

test("on a company: the searches can be edited, and only a click opens LinkedIn", async ({ page }) => {
  const stub = await stubApp(page);
  await page.goto(`/companies/${COMPANY.id}`);
  const panel = page.getByRole("region", { name: "Find on LinkedIn" });
  await expect(panel.getByRole("textbox", { name: "Alumni of State University" })).toHaveValue(`"${COMPANY.name}" "State University"`);
  await expect(panel.getByRole("textbox", { name: "People in this role" })).toHaveCount(0);
  expect(stub.linkedIn).toEqual([]);

  await panel.getByRole("textbox", { name: "Recruiters" }).fill("talent partner");
  const link = panel.getByRole("link", { name: "Search LinkedIn: Recruiters" });
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  const [tab] = await Promise.all([page.waitForEvent("popup"), link.click()]);

  await tab.waitForLoadState();
  expect(tab.url()).toBe(`${SEARCH}talent%20partner`);
  expect(await tab.evaluate(() => window.opener)).toBeNull();
});

for (const [where, url] of [
  ["on the application page", `/applications/${APPLICATION.id}`],
  ["in the kanban drawer", `/dashboard?app=${APPLICATION.id}`],
]) {
  test(`${where}: offers the role search`, async ({ page }) => {
    const stub = await stubApp(page);
    await page.route(/\/api\/applications\?view=kanban/, (route) => route.fulfill(json({ items: [], total: 0 })));
    await page.goto(url);

    await expect(page.getByRole("textbox", { name: "People in this role" })).toHaveValue(`"${COMPANY.name}" "${APPLICATION.role_title}"`);
    expect(stub.linkedIn).toEqual([]);
  });
}

test("from a Discovery posting on a phone-width screen: open its company's people and save one", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const stub = await stubApp(page);
  await page.goto("/discover?view=saved");

  const button = page.getByRole("button", { name: "People", exact: true });
  expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await button.click();
  const drawer = page.getByRole("dialog", { name: `People at ${COMPANY.name}` });
  await expect(drawer.getByRole("textbox", { name: "People in this role" })).toHaveValue(`"${COMPANY.name}" "Backend Engineer"`);
  expect(stub.linked).toEqual(["POST"]);

  for (const name of ["Add person", "Close", "Search LinkedIn: Recruiters"]) {
    const control = drawer.getByRole(name.startsWith("Search") ? "link" : "button", { name });
    expect((await control.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  expect((await drawer.getByRole("textbox", { name: "Recruiters" }).boundingBox())?.height).toBeGreaterThanOrEqual(44);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await drawer.getByRole("button", { name: "Add person" }).click();
  const adding = page.getByRole("dialog", { name: "Add a person" });
  await adding.getByLabel("Name").fill("Grace Hopper");
  await adding.getByRole("button", { name: "Add person" }).click();

  await expect(drawer.getByTestId("person-p-1")).toContainText("Grace Hopper");
  expect(stub.posted).toEqual([{ company_id: COMPANY.id, name: "Grace Hopper" }]);
  expect(stub.linkedIn).toEqual([]);
});
