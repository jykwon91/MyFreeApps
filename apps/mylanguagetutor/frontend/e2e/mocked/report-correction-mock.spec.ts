/**
 * No-backend E2E for flagging a correction ("Not right?" under a suggestion):
 * one tap sends the turn's id and the correction's position (nothing from the
 * transcript), the button becomes "Thanks, noted." and can't be sent twice, a
 * failed send says so and can be tried again, and each correction in a turn
 * reports on its own.
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { LEARNER_WITH_MISTAKE, TUTOR_GREETING } from "./constants/practiceText";
import { REPORT_CORRECTION } from "./constants/stubbedEndpoints";
import { GREETINGS } from "./fixtures/catalogFixtures";
import { turnIdAt } from "./fixtures/fixtureIds";
import { openPractice, sendTyped } from "./fixtures/practiceScreen";
import { signedInTutor } from "./fixtures/signedInTutor";
import { completeTurn } from "./fixtures/turnEvents";
import { correctionOf } from "./fixtures/tutorFixtures";

const SECOND = correctionOf({ error_span: "yo es", corrected_span: "yo soy", explanation: "Use soy." });

async function practiceWithTwoCorrections(page: Parameters<typeof signedInTutor>[0], failWith: string[] = []) {
  const api = await signedInTutor(page, {
    turns: [completeTurn({ reply: TUTOR_GREETING, corrections: [correctionOf(), SECOND], goalsMet: [0] })],
    failWith,
  });
  await openPractice(page, GREETINGS.title);
  await sendTyped(page, LEARNER_WITH_MISTAKE);
  await expect(page.getByRole("list", { name: "Suggestions" })).toBeVisible();
  return api;
}

test("one tap reports that correction by turn id and position, then it says thanks and can't be sent again", async ({ page }) => {
  const api = await practiceWithTwoCorrections(page);
  const reports = page.getByRole("button", { name: "Not right?" });
  await expect(reports).toHaveCount(2);

  await reports.nth(1).click();
  await expect(page.getByRole("status").filter({ hasText: "Thanks, noted." })).toHaveCount(1);
  await expect(reports).toHaveCount(1);

  const sent = api.writes.filter((write) => write.path === "/feedback/corrections");
  expect(sent.map((write) => write.body)).toEqual([{ turn_id: turnIdAt(1), correction_index: 1 }]);
  // Ids only: nothing the learner said or the tutor suggested travels with the report.
  expect(JSON.stringify(sent)).not.toContain(correctionOf().error_span);
});

test("a failed report says so and Not right? tries again", async ({ page }) => {
  const api = await practiceWithTwoCorrections(page, [REPORT_CORRECTION]);
  await page.getByRole("button", { name: "Not right?" }).first().click();
  await expect(page.getByRole("alert").filter({ hasText: "Couldn't send that. Try again." })).toBeVisible();

  api.stopFailing(REPORT_CORRECTION);
  await page.getByRole("button", { name: "Not right?" }).first().click();
  await expect(page.getByRole("status").filter({ hasText: "Thanks, noted." })).toBeVisible();
});

test("the report button is a 44px touch target on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await practiceWithTwoCorrections(page);
  const box = await page.getByRole("button", { name: "Not right?" }).first().boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
});
