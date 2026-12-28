/**
 * No-backend E2E for drafting a message: draft (Claude stubbed by the API stub), edit, copy and open
 * the profile, then mark it requested. The app itself sends nothing to linkedin.com.
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import type { Page } from "@playwright/test";
import { applyPersonPatch, nextPersonVersion, patchFields } from "@myjobhunter/api-client/__tests__/support/personPatch";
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

interface DraftStub {
  /** What each PATCH changed, without the version it was sent on. */
  patched: unknown[];
  drafted: unknown[];
  /** Requests that left the app for linkedin.com. It must make none. */
  linkedIn: string[];
  /** A change made on another device: the server holds it, on a new version, and the page doesn't know yet. */
  set: (change: Partial<Person>) => void;
}

/** Holds Sam in memory as the API would: a draft is saved on them, and a PATCH on an old version is refused. */
async function stubPeople(page: Page): Promise<DraftStub> {
  let sam = SAM;
  const stub: DraftStub = { patched: [], drafted: [], linkedIn: [], set: (change) => (sam = { ...sam, ...change, updated_at: nextPersonVersion() }) };
  page.on("request", (request) => {
    if (new URL(request.url()).hostname.endsWith("linkedin.com")) stub.linkedIn.push(request.url());
  });
  await stubSignedInShell(page);
  await page.route(/\/api\/people(\/[^?]*)?(\?|$)/, async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      stub.drafted.push(request.postDataJSON());
      sam = { ...sam, connection_note: DRAFT, updated_at: nextPersonVersion() };
      return route.fulfill(json({ text: DRAFT, length: DRAFT.length, limit: 200, person: sam }));
    }
    if (request.method() === "PATCH") {
      const body = request.postDataJSON() as Record<string, unknown>;
      stub.patched.push(patchFields(body));
      const { reply, saved } = applyPersonPatch(sam, body);
      if (saved !== null) sam = saved;
      return route.fulfill(json(reply.data, reply.status));
    }
    return route.fulfill(json({ items: [sam], total: 1 }));
  });
  return stub;
}

test("draft, edit, copy and open the profile, then mark it requested", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  // Record the new tab instead of opening LinkedIn.
  await page.addInitScript(() => {
    window.open = (url) => {
      (window as unknown as { opened: string[] }).opened = [String(url)];
      return null;
    };
  });
  const { patched, drafted, linkedIn } = await stubPeople(page);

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

test("a follow-up changed on another device shows in the dialog once a draft comes back, and is saved on, not over", async ({ page }) => {
  const stub = await stubPeople(page);
  await page.goto("/people");
  await page.getByRole("button", { name: "Draft a message to Sam Lee" }).click();
  const dialog = page.getByRole("dialog", { name: "Message to Sam Lee" });
  stub.set({ follow_up_message: "Written on the phone" });

  await dialog.getByRole("button", { name: "Write draft" }).click();
  await expect(dialog.getByRole("textbox", { name: "Connection note" })).toHaveValue(DRAFT);
  await dialog.getByRole("tab", { name: "Follow-up" }).click();
  const followUp = dialog.getByRole("textbox", { name: "Follow-up message" });
  await expect(followUp).toHaveValue("Written on the phone");
  await followUp.fill("Written on the phone, then here");
  await dialog.getByRole("button", { name: "Close" }).click();

  await expect(dialog).toHaveCount(0);
  await expect.poll(() => stub.patched).toEqual([{ follow_up_message: "Written on the phone, then here" }]);
  await expect(page.getByText("This person was changed since you opened it. Review them and try again.", { exact: true })).toHaveCount(0);
});
