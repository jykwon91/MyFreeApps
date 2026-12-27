/**
 * No-backend E2E for the conversation history (/history): past conversations
 * list newest first with their scenario, date and turn count (never a mistake
 * count), one opens read-only with its corrections, delete asks first and then
 * removes it, a deleted or foreign one says not found, a failed load recovers
 * with Try again, and the loading skeleton lines up with the loaded list.
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { LIST_SESSIONS } from "./constants/stubbedEndpoints";
import { PHONE_VIEWPORT } from "./constants/viewports";
import { NOW } from "./constants/fixtureTimes";
import { sessionIdAt, turnIdAt } from "./fixtures/fixtureIds";
import { signedInTutor } from "./fixtures/signedInTutor";
import { correctionOf } from "./fixtures/tutorFixtures";
import { expectBoxesLineUp, measureBoxes } from "@platform/ui/test-support/layoutShift";
import { holdReads } from "@platform/ui/test-support/routeControls";
import type { TutorSessionDetail } from "@mylanguagetutor/api-client/types/tutor/tutor-session-detail";

const CAFE: TutorSessionDetail = {
  id: sessionIdAt(1),
  language_code: "es",
  scenario_slug: "cafe",
  level: "beginner",
  status: "ended",
  turn_count: 1,
  created_at: NOW,
  updated_at: NOW,
  ended_at: NOW,
  turns: [
    {
      id: turnIdAt(1),
      seq: 1,
      status: "complete",
      learner_text: "Quiero un café",
      reply_text: "¡Claro! ¿Algo más?",
      corrections: { items: [correctionOf()], retry_prompt: null, scenario_state: { goals_met: [0], complete: false } },
      translation_text: "Sure! Anything else?",
      created_at: NOW,
    },
  ],
};
const GREETINGS: TutorSessionDetail = {
  ...CAFE,
  id: sessionIdAt(2),
  scenario_slug: "greetings",
  status: "active",
  turn_count: 0,
  turns: [],
};

test("lists past conversations and opens one read-only with its suggestions", async ({ page }) => {
  await signedInTutor(page, { history: [CAFE, GREETINGS] });
  await page.goto("/history");

  await expect(page.getByRole("heading", { name: "Past conversations" })).toBeVisible();
  const rows = page.getByRole("main").getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("At the café");
  await expect(rows.nth(0)).toContainText("1 turn");
  await expect(rows.nth(1)).toContainText("Not finished");
  await expect(page.getByText(/deleted after 90 days of inactivity/)).toBeVisible();

  await rows.nth(0).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`/history/${CAFE.id}$`));
  await expect(page.getByText("Quiero un café")).toBeVisible();
  await expect(page.getByText("¡Claro! ¿Algo más?")).toBeVisible();
  await expect(page.getByRole("list", { name: "Suggestions" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Replay/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Show translation" }).click();
  await expect(page.getByText("Sure! Anything else?")).toBeVisible();
});

test("delete asks first, keeps the conversation on Keep it, and removes it on Delete", async ({ page }) => {
  const api = await signedInTutor(page, { history: [CAFE, GREETINGS] });
  await page.goto(`/history/${CAFE.id}`);

  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("This can't be undone.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Keep it" }).click();
  expect(api.writes).toHaveLength(0);

  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/history$/);
  expect(api.writes.map((write) => `${write.method} ${write.path}`)).toEqual([`DELETE /sessions/${CAFE.id}`]);
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
});

test("a conversation that is gone says so, with a way back", async ({ page }) => {
  await signedInTutor(page, { history: [] });
  await page.goto(`/history/${CAFE.id}`);
  await expect(page.getByRole("heading", { name: "Conversation not found" })).toBeVisible();
  await page.getByRole("link", { name: "All conversations" }).click();
  await expect(page.getByRole("heading", { name: "No conversations yet" })).toBeVisible();
});

test("a failed load says so and Try again recovers", async ({ page }) => {
  const api = await signedInTutor(page, { history: [CAFE], failWith: [LIST_SESSIONS] });
  await page.goto("/history");
  await expect(page.getByText("Couldn't load your past conversations.")).toBeVisible();
  api.stopFailing(LIST_SESSIONS);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
});

test("on a phone the rows are full-width touch targets", async ({ page }) => {
  await page.setViewportSize(PHONE_VIEWPORT);
  await signedInTutor(page, { history: [CAFE] });
  await page.goto("/history");
  const box = await page.getByRole("main").getByRole("link").first().boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  expect(box?.width).toBeLessThanOrEqual(PHONE_VIEWPORT.width);
});

test("the loading skeleton's rows line up with the loaded list", async ({ page }) => {
  await signedInTutor(page, { history: [CAFE, GREETINGS] });
  const gate = await holdReads(page, /\/api\/sessions(\?|$)/);
  try {
    await page.goto("/history");
    const skeleton = page.getByLabel("Loading your past conversations");
    await expect(skeleton).toBeVisible();
    const skeletonRows = skeleton.getByRole("listitem");
    await expect.poll(() => skeletonRows.count()).toBeGreaterThan(1);
    const boxes = (await measureBoxes(skeletonRows)).slice(0, 2);
    gate.release();
    const loaded = page.getByRole("main").getByRole("listitem");
    await expect(loaded).toHaveCount(2);
    await expect(skeleton).toHaveCount(0);
    await expectBoxesLineUp(boxes, loaded);
  } finally {
    gate.release();
  }
});
