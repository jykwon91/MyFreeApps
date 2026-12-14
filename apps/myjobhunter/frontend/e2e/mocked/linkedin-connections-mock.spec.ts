/**
 * No-backend E2E for the LinkedIn connections export: import it on the People page, then on a
 * company page see who is already known there and save one of them; delete the import. The app
 * makes no request to linkedin.com.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import type { LinkedInConnection } from "@myjobhunter/api-client/types/linkedin-connection/linkedin-connection";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubSignedInShell } from "@platform/ui/test-support/mockSession";
import { mockCompany } from "./fixtures/mockData";

const COMPANY = mockCompany();
const TIMESTAMP = "2026-12-01T12:00:00+00:00";
const CSV = [
  "First Name,Last Name,URL,Email Address,Company,Position,Connected On",
  `Ada,Example,https://www.linkedin.com/in/ada-example,,${COMPANY.name},Engineer,05 Jan 2024`,
].join("\n");

const ADA: LinkedInConnection = {
  id: "c-1",
  first_name: "Ada",
  last_name: "Example",
  profile_url: "https://www.linkedin.com/in/ada-example/",
  company: COMPANY.name,
  position: "Engineer",
  connected_on: "2024-01-05",
  person_id: null,
};

const SAVED: Person = {
  id: "p-1", user_id: "u-1", company_id: COMPANY.id, company_name: COMPANY.name, application_id: null,
  name: "Ada Example", title: "Engineer", email: null, linkedin_url: ADA.profile_url, role: null, notes: null,
  connection_note: null, follow_up_message: null, status: "connected", status_changed_at: TIMESTAMP,
  next_follow_up_on: null, follow_up_due: false, is_first_degree: true, created_at: TIMESTAMP, updated_at: TIMESTAMP,
};

async function stubApi(page: Page) {
  const stub = { imported: false, tracked: [] as unknown[], linkedIn: [] as string[] };
  page.on("request", (request) => {
    if (new URL(request.url()).hostname.endsWith("linkedin.com")) stub.linkedIn.push(request.url());
  });
  const people = () => (stub.tracked.length > 0 ? [SAVED] : []);
  await stubSignedInShell(page);
  await page.route(new RegExp(`/api/companies/${COMPANY.id}$`), (route) => route.fulfill(json(COMPANY)));
  await page.route(/\/api\/applications(\?|$)/, (route) => route.fulfill(json({ items: [], total: 0 })));
  await page.route(/\/api\/people(\?|$)/, (route) => route.fulfill(json({ items: people(), total: people().length })));
  await page.route(/\/api\/linkedin-connections\/summary$/, (route) =>
    route.fulfill(json(stub.imported ? { count: 1, imported_at: TIMESTAMP } : { count: 0, imported_at: null })),
  );
  await page.route(/\/api\/linkedin-connections\/import$/, (route) => {
    stub.imported = true;
    return route.fulfill(json({ imported: 1, skipped: 0 }));
  });
  await page.route(/\/api\/linkedin-connections$/, (route) => {
    stub.imported = false;
    return route.fulfill({ status: 204 });
  });
  await page.route(new RegExp(`/api/companies/${COMPANY.id}/connections$`), (route) => {
    const items = stub.imported ? [{ ...ADA, person_id: stub.tracked.length > 0 ? SAVED.id : null }] : [];
    return route.fulfill(json({ items, total: items.length }));
  });
  await page.route(/\/api\/linkedin-connections\/c-1\/track$/, (route) => {
    stub.tracked.push(route.request().postDataJSON());
    return route.fulfill(json(SAVED, 201));
  });
  return stub;
}

test("import, see who is known at a company, track one, delete the import", async ({ page }) => {
  const stub = await stubApi(page);
  await page.goto("/people");
  const panel = page.getByRole("region", { name: "LinkedIn connections" });
  await expect(panel.getByText("Choose Get a copy of your data.")).toBeVisible();

  const chooser = page.waitForEvent("filechooser");
  await panel.getByRole("button", { name: "Import connections" }).click();
  await (await chooser).setFiles({ name: "Connections.csv", mimeType: "text/csv", buffer: Buffer.from(CSV) });
  await expect(panel.getByRole("status")).toHaveText("Imported 1 connection.");
  await expect(panel.getByRole("button", { name: "Replace with a new export" })).toBeVisible();

  await page.goto(`/companies/${COMPANY.id}`);
  const known = page.getByRole("group", { name: `People you already know at ${COMPANY.name}` });
  await known.getByRole("button", { name: "Track Ada Example" }).click();
  await expect(known.getByText("Tracked", { exact: true })).toBeVisible();
  expect(stub.tracked).toEqual([{ company_id: COMPANY.id, application_id: null }]);
  await expect(page.getByTestId("person-p-1").getByText("1st-degree")).toBeVisible();

  await page.goto("/people");
  await panel.getByRole("button", { name: "Delete connections" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete connections" }).click();
  await expect(panel.getByRole("button", { name: "Import connections" })).toBeVisible();
  expect(stub.linkedIn).toEqual([]);
});

test("on a phone-width screen the controls are at least 44px and nothing scrolls sideways", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const stub = await stubApi(page);
  stub.imported = true;
  await page.goto(`/companies/${COMPANY.id}`);
  const track = await page.getByRole("button", { name: "Track Ada Example" }).boundingBox();
  expect(track?.height).toBeGreaterThanOrEqual(44);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await page.goto("/people");
  for (const name of ["Replace with a new export", "Delete connections"]) {
    const box = await page.getByRole("button", { name }).boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
});
