/**
 * No-backend E2E for drafting a message: draft (Claude stubbed by the API stub), edit, copy and open
 * the profile, then mark it requested. The app itself sends nothing to linkedin.com.
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubSignedInShell } from "@platform/ui/test-support/mockSession";
import { mockCompany } from "./fixtures/mockData";

const COMPANY = mockCompany();
const PROFILE = "https://www.linkedin.com/in/sam-lee/";
const DRAFT = "Hi Sam, I build billing systems and would like to connect.";
const EDITED = "Hi Sam, let's connect.";

const SAM: Person = {
  id: "p-1",
  user_id: "u-1",
  company_id: COMPANY.id,
  company_name: COMPANY.name,
  application_id: null,
  name: "Sam Lee",
  title: null,
  email: null,
  linkedin_url: PROFILE,
  role: "recruiter",
  notes: null,
  connection_note: null,
  follow_up_message: null,
  status: "to_contact",
  status_changed_at: null,
  next_follow_up_on: null,
  follow_up_due: false,
  is_first_degree: false,
  created_at: "2026-12-01T00:00:00+00:00",
  updated_at: "2026-12-01T00:00:00+00:00",
};

test("draft, edit, copy and open the profile, then mark it requested", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  // Record the new tab instead of opening LinkedIn.
  await page.addInitScript(() => {
    window.open = (url) => {
      (window as unknown as { opened: string[] }).opened = [String(url)];
      return null;
    };
  });
  let sam = SAM;
  const patched: unknown[] = [];
  const drafted: unknown[] = [];
  const linkedIn: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).hostname.endsWith("linkedin.com")) linkedIn.push(request.url());
  });
  await stubSignedInShell(page);
  await page.route(/\/api\/people(\/[^?]*)?(\?|$)/, async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      drafted.push(request.postDataJSON());
      sam = { ...sam, connection_note: DRAFT };
      return route.fulfill(json({ text: DRAFT, length: DRAFT.length, limit: 200 }));
    }
    if (request.method() === "PATCH") {
      const patch = request.postDataJSON() as Partial<Person>;
      patched.push(patch);
      sam = { ...sam, ...patch };
      return route.fulfill(json(sam));
    }
    return route.fulfill(json({ items: [sam], total: 1 }));
  });

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/people");
  await page.getByRole("button", { name: "Draft a message to Sam Lee" }).click();
  const dialog = page.getByRole("dialog", { name: "Message to Sam Lee" });
  await expect(dialog.getByText("0 / 200")).toBeVisible();

  await dialog.getByRole("button", { name: "Write draft" }).click();
  const note = dialog.getByRole("textbox", { name: "Connection note" });
  await expect(note).toHaveValue(DRAFT);
  await expect(dialog.getByText(`${DRAFT.length} / 200`)).toBeVisible();
  await note.fill(EDITED);

  const copyAndOpen = dialog.getByRole("button", { name: "Copy & open profile" });
  expect((await copyAndOpen.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await copyAndOpen.click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(EDITED);
  expect(await page.evaluate(() => (window as unknown as { opened: string[] }).opened)).toEqual([PROFILE]);

  await dialog.getByRole("button", { name: "Mark requested" }).click();
  await expect(dialog).toHaveCount(0);
  expect(drafted).toEqual([{ kind: "connection_note" }]);
  expect(patched).toEqual([{ connection_note: EDITED }, { status: "requested" }]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  // They have moved to the Requested filter, and the edit is still there on reopening.
  await page.getByRole("button", { name: "Requested (1)" }).click();
  await page.getByRole("button", { name: "Draft a message to Sam Lee" }).click();
  await expect(page.getByRole("textbox", { name: "Connection note" })).toHaveValue(EDITED);
  expect(linkedIn).toEqual([]);
});
