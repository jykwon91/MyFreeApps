/**
 * No-backend E2E for outreach: the Dashboard says who is due, the People page changes a status and a
 * follow-up date, and the strip goes once nobody is left to follow up with.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { personChangedRefusal } from "@myjobhunter/api-client/__tests__/support/personChangedRefusal";
import { nextPersonVersion, patchFields } from "@myjobhunter/api-client/__tests__/support/personPatch";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { FOLLOW_UP_MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { formatCalendarDate } from "@myjobhunter/api-client/utils/formatCalendarDate";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubSignedInShell } from "@platform/ui/test-support/mockSession";
import { toast } from "@platform/ui/test-support/toast";
import { mockCompany } from "./fixtures/mockData";

const COMPANY = mockCompany();
const TODAY = "2026-12-14";
/** Where the stub schedules the next follow-up once someone is marked messaged. */
const FOLLOW_UP_AFTER_MESSAGED = "2026-12-19";

const SAM: Person = {
  id: "p-1",
  user_id: "u-1",
  company_id: COMPANY.id,
  company_name: COMPANY.name,
  application_id: null,
  name: "Sam Lee",
  title: null,
  email: null,
  linkedin_url: null,
  role: "recruiter",
  notes: null,
  connection_note: null,
  follow_up_message: null,
  status: "requested",
  status_changed_at: "2026-12-07T12:00:00+00:00",
  next_follow_up_on: TODAY,
  follow_up_due: true,
  is_first_degree: false,
  created_at: "2026-12-01T00:00:00+00:00",
  updated_at: "2026-12-07T12:00:00+00:00",
};

interface FollowUpsStub {
  /** What each PATCH changed, without the version it was sent on. */
  patched: unknown[];
  /** A change made on another device: the server holds it, on a new version, and the page doesn't know yet. */
  set: (change: Partial<Person>) => void;
}

/**
 * Holds one person in memory, so what the pages show after a write is what GET /people then returned. A PATCH sent on
 * a version other than the one held is refused with the person as they are, as the API does.
 */
async function stubPages(page: Page): Promise<FollowUpsStub> {
  let sam = SAM;
  const stub: FollowUpsStub = { patched: [], set: (change) => (sam = { ...sam, ...change, updated_at: nextPersonVersion() }) };
  await stubSignedInShell(page);
  await page.route(/\/api\/applications(\/kanban)?(\?|$)/, (route) => route.fulfill(json({ items: [], total: 0 })));
  await page.route(/\/api\/people(\/[^?]*)?(\?|$)/, async (route) => {
    const request = route.request();
    if (request.method() === "PATCH") {
      const body = request.postDataJSON() as Record<string, unknown>;
      const patch = patchFields(body) as Partial<Person>;
      stub.patched.push(patch);
      if (body.expected_updated_at !== sam.updated_at) return route.fulfill(json(personChangedRefusal(sam).data, 409));
      const next = patch.status === "messaged" ? FOLLOW_UP_AFTER_MESSAGED : (patch.next_follow_up_on ?? sam.next_follow_up_on);
      sam = { ...sam, ...patch, next_follow_up_on: next, follow_up_due: next !== null && next <= TODAY, updated_at: nextPersonVersion() };
      return route.fulfill(json(sam));
    }
    const dueOnly = new URL(request.url()).searchParams.has("due");
    const items = dueOnly && !sam.follow_up_due ? [] : [sam];
    return route.fulfill(json({ items, total: items.length }));
  });
  return stub;
}

test("from the Dashboard strip to a new status and follow-up date", async ({ page }) => {
  const stub = await stubPages(page);
  await page.goto("/dashboard");

  await page.getByRole("link", { name: "1 follow-up due today" }).click();
  await expect(page).toHaveURL(/\/people\?due=1$/);
  const row = page.getByTestId("people-row-p-1");
  await expect(row.getByText("Due", { exact: true })).toBeVisible();

  await row.getByRole("button", { name: /Status of Sam Lee/ }).click();
  await page.getByRole("menuitemradio", { name: "Messaged" }).click();
  await expect(toast(page, FOLLOW_UP_MESSAGES.statusSavedWithDay("Messaged", formatCalendarDate(FOLLOW_UP_AFTER_MESSAGED)))).toBeVisible();
  await expect(page.getByText("No follow-ups due.")).toBeVisible();

  await page.getByRole("button", { name: "Messaged (1)" }).click();
  await row.getByRole("button", { name: /Follow-up date for Sam Lee/ }).click();
  await row.getByLabel("Follow-up date", { exact: true }).fill("2027-01-05");
  await row.getByRole("button", { name: "Save date" }).click();
  await expect(page.getByText("Follow-up date saved", { exact: true })).toBeVisible();
  await expect(row.getByText(/Follow up Jan 5, 2027/)).toBeVisible();
  expect(stub.patched).toEqual([{ status: "messaged" }, { next_follow_up_on: "2027-01-05" }]);

  await page.getByRole("link", { name: "Dashboard" }).first().click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("link", { name: /follow-ups? due today/ })).toHaveCount(0);
});

test("a status change refused because it changed on another device says so and shows that change", async ({ page }) => {
  const stub = await stubPages(page);
  await page.goto("/people");
  const row = page.getByTestId("people-row-p-1");
  await expect(row.getByRole("button", { name: /Status of Sam Lee/ })).toBeVisible();
  stub.set({ status: "connected", next_follow_up_on: null, follow_up_due: false });

  await row.getByRole("button", { name: /Status of Sam Lee/ }).click();
  await page.getByRole("menuitemradio", { name: "Messaged" }).click();

  await expect(page.getByText("This person was changed since you opened it. Review them and try again.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Connected (1)" })).toBeVisible();
  expect(stub.patched).toEqual([{ status: "messaged" }]);
});

test("the People page fits a phone, with full-size controls", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await stubPages(page);
  await page.goto("/people");
  const row = page.getByTestId("people-row-p-1");
  for (const control of [
    row.getByRole("button", { name: /Status of/ }),
    row.getByRole("button", { name: /Follow-up date for/ }),
    row.getByRole("link", { name: COMPANY.name }),
    page.getByRole("button", { name: "Due (1)" }),
  ]) {
    expect((await control.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
