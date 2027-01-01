/**
 * No-backend E2E for saved people: on a company page add, edit and remove one; a profile that is
 * already saved offers to open it; on an application the list is split, both on the full page and
 * in the kanban drawer. The stubs hold the people in memory, so the list the UI shows after each
 * write is what the refetched GET /people returned.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { applyPersonPatch, patchFields } from "@myjobhunter/api-client/__tests__/support/personPatch";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubSignedInShell } from "@platform/ui/test-support/mockSession";
import { mockApplication, mockCompany } from "./fixtures/mockData";

const APPLICATION = mockApplication();
const COMPANY = mockCompany();
const TIMESTAMP = "2026-11-01T00:00:00+00:00";

function person(overrides: Partial<Person> & Pick<Person, "id">): Person {
  return {
    user_id: APPLICATION.user_id,
    company_id: APPLICATION.company_id,
    application_id: null,
    name: null,
    title: null,
    email: null,
    linkedin_url: null,
    role: null,
    notes: null,
    connection_note: null,
    follow_up_message: null,
    company_name: COMPANY.name,
    status: "to_contact",
    status_changed_at: null,
    next_follow_up_on: null,
    follow_up_due: false,
    is_first_degree: false,
    created_at: TIMESTAMP,
    updated_at: TIMESTAMP,
    ...overrides,
  };
}

const SAM = person({
  id: "p-1",
  application_id: APPLICATION.id,
  name: "Sam Lee",
  role: "recruiter",
  linkedin_url: "https://www.linkedin.com/in/sam-lee/",
});

interface PeopleStub {
  posted: unknown[];
  /** What each PATCH changed, without the version it was sent on. */
  patched: unknown[];
  /** The version each PATCH was sent on. */
  versions: unknown[];
  deleted: string[];
  /** Requests that left the app for linkedin.com. It must make none. */
  linkedIn: string[];
  /** A change made on another device: the server holds it, on a new version, and the page doesn't know yet. */
  set: (id: string, change: Partial<Person>) => void;
}

async function stubPages(page: Page, initial: Person[]): Promise<PeopleStub> {
  let people = [...initial];
  const stub: PeopleStub = {
    posted: [],
    patched: [],
    versions: [],
    deleted: [],
    linkedIn: [],
    set: (id, change) => {
      people = people.map((entry) => (entry.id === id ? { ...entry, ...change, updated_at: `${entry.updated_at}-elsewhere` } : entry));
    },
  };
  page.on("request", (request) => {
    if (new URL(request.url()).hostname.endsWith("linkedin.com")) stub.linkedIn.push(request.url());
  });
  await stubSignedInShell(page);
  await page.route(new RegExp(`/api/applications/${APPLICATION.id}$`), (route) =>
    route.fulfill(json({ ...APPLICATION, events: [], contacts: [] })),
  );
  await page.route(new RegExp(`/api/applications/${APPLICATION.id}/events`), (route) =>
    route.fulfill(json({ items: [], total: 0 })),
  );
  await page.route(/\/api\/documents(\?|$)/, (route) => route.fulfill(json({ items: [], total: 0 })));
  await page.route(/\/api\/applications(\?|$)/, (route) => route.fulfill(json({ items: [], total: 0 })));
  await page.route(new RegExp(`/api/companies/${COMPANY.id}$`), (route) => route.fulfill(json(COMPANY)));
  await page.route(/\/api\/people(\/[^?]*)?(\?|$)/, async (route) => {
    const request = route.request();
    const id = new URL(request.url()).pathname.split("/people/")[1];
    if (request.method() === "GET") {
      if (id !== undefined) return route.fulfill(json(people.find((entry) => entry.id === id)));
      return route.fulfill(json({ items: people, total: people.length }));
    }
    if (request.method() === "POST") {
      const body = request.postDataJSON() as Partial<Person>;
      stub.posted.push(body);
      if (body.linkedin_url?.includes("sam-lee")) {
        const detail = { code: "PERSON_ALREADY_SAVED", message: "Already saved", existing_id: SAM.id };
        return route.fulfill(json({ detail }, 409));
      }
      const created = person({ id: `p-${stub.posted.length + 100}`, ...body });
      people = [...people, created];
      return route.fulfill(json(created, 201));
    }
    if (request.method() === "PATCH") {
      const body = request.postDataJSON() as Record<string, unknown>;
      stub.patched.push(patchFields(body));
      stub.versions.push(body.expected_updated_at);
      const { reply, saved } = applyPersonPatch(people.find((entry) => entry.id === id) as Person, body);
      if (saved !== null) people = people.map((entry) => (entry.id === id ? saved : entry));
      return route.fulfill(json(reply.data, reply.status));
    }
    stub.deleted.push(id ?? "");
    people = people.filter((entry) => entry.id !== id);
    return route.fulfill({ status: 204 });
  });
  return stub;
}

test("on a company: an edit refused because the person changed on another device shows that change and keeps the edit", async ({ page }) => {
  const stub = await stubPages(page, [SAM]);
  await page.goto(`/companies/${COMPANY.id}`);
  await page.getByRole("button", { name: "Edit Sam Lee" }).click();
  const editing = page.getByRole("dialog", { name: "Edit person" });
  stub.set(SAM.id, { title: "Set on the phone" });
  await editing.getByLabel("Why this person").fill("Met at a meetup");

  await editing.getByRole("button", { name: "Save" }).click();

  await expect(page.getByText("This person was changed since you opened it. Review them and try again.", { exact: true })).toBeVisible();
  await expect(editing.getByLabel("Title")).toHaveValue("Set on the phone");
  await expect(editing.getByLabel("Why this person")).toHaveValue("Met at a meetup");
  await editing.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Changes saved", { exact: true })).toBeVisible();
  expect(stub.patched).toEqual([{ notes: "Met at a meetup" }, { notes: "Met at a meetup" }]);
  expect(stub.versions).toEqual([TIMESTAMP, `${TIMESTAMP}-elsewhere`]);
});

test("on a company: add, edit and remove a person", async ({ page }) => {
  const stub = await stubPages(page, []);
  await page.goto(`/companies/${COMPANY.id}`);
  const section = page.getByRole("region", { name: "People" });
  await expect(section.getByText(/No one saved yet/)).toBeVisible();

  await section.getByRole("button", { name: "Add person" }).click();
  const adding = page.getByRole("dialog", { name: "Add a person" });
  await adding.getByLabel("Name").fill("Grace Hopper");
  await adding.getByLabel("LinkedIn profile").fill("linkedin.com/in/grace");
  await adding.getByLabel("Relationship").selectOption("alumni");
  await adding.getByLabel("Why this person").fill("Same university");
  await adding.getByRole("button", { name: "Add person" }).click();

  await expect(page.getByText("Person added", { exact: true })).toBeVisible();
  await expect(adding).toHaveCount(0);
  expect(stub.posted).toEqual([
    {
      company_id: COMPANY.id,
      name: "Grace Hopper",
      linkedin_url: "https://linkedin.com/in/grace",
      role: "alumni",
      notes: "Same university",
    },
  ]);
  const row = page.getByTestId("person-p-101");
  await expect(row.getByText("Alumni")).toBeVisible();
  await expect(row.getByRole("link", { name: "Open Grace Hopper's LinkedIn profile" })).toBeVisible();

  await row.getByRole("button", { name: "Edit Grace Hopper" }).click();
  const editing = page.getByRole("dialog", { name: "Edit person" });
  await editing.getByLabel("Title").fill("Principal Engineer");
  await editing.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Changes saved", { exact: true })).toBeVisible();
  await expect(row.getByText("Principal Engineer")).toBeVisible();
  expect(stub.patched).toEqual([{ title: "Principal Engineer" }]);
  expect(stub.versions).toEqual([TIMESTAMP]);

  await row.getByRole("button", { name: "Remove Grace Hopper" }).click();
  await page.getByRole("dialog", { name: "Remove this person?" }).getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Person removed", { exact: true })).toBeVisible();
  await expect(row).toHaveCount(0);
  expect(stub.deleted).toEqual(["p-101"]);
  expect(stub.linkedIn).toEqual([]);
});

test("a profile that is already saved opens the saved person", async ({ page }) => {
  await stubPages(page, [SAM]);
  await page.goto(`/companies/${COMPANY.id}`);

  await page.getByRole("button", { name: "Add person" }).click();
  const adding = page.getByRole("dialog", { name: "Add a person" });
  await adding.getByLabel("LinkedIn profile").fill("linkedin.com/in/sam-lee");
  await adding.getByRole("button", { name: "Add person" }).click();
  await adding.getByRole("button", { name: "Open existing" }).click();

  await expect(page.getByRole("dialog", { name: "Edit person" }).getByLabel("Name")).toHaveValue("Sam Lee");
});

for (const [where, url] of [
  ["on the application page", `/applications/${APPLICATION.id}`],
  ["in the kanban drawer", `/dashboard?app=${APPLICATION.id}`],
]) {
  test(`${where}: splits the people and adds one to the application`, async ({ page }) => {
    const other = person({ id: "p-2", name: "Ada Byron" });
    const stub = await stubPages(page, [SAM, other]);
    await page.route(/\/api\/applications\?view=kanban/, (route) => route.fulfill(json({ items: [], total: 0 })));
    await page.goto(url);
    const section = page.getByRole("region", { name: "People" });
    await expect(section.getByRole("heading", { name: "For this application" })).toBeVisible();
    await expect(section.getByRole("heading", { name: `Others at ${COMPANY.name}` })).toBeVisible();

    await section.getByRole("button", { name: "Add person" }).click();
    const adding = page.getByRole("dialog", { name: "Add a person" });
    await adding.getByLabel("Email").fill("grace@acme.com");
    await adding.getByRole("button", { name: "Add person" }).click();

    await expect(page.getByTestId("person-p-101")).toBeVisible();
    expect(stub.posted).toEqual([
      { company_id: COMPANY.id, application_id: APPLICATION.id, email: "grace@acme.com" },
    ]);
  });
}

test("on a phone-width screen the controls are at least 44px and nothing scrolls sideways", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await stubPages(page, [SAM]);
  await page.goto(`/companies/${COMPANY.id}`);

  for (const name of ["Add person", "Edit Sam Lee", "Remove Sam Lee"]) {
    const box = await page.getByRole("button", { name }).boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
