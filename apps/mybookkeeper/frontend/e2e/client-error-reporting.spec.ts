import { test, expect } from "./fixtures/auth";
import { deleteClientErrorReports as deleteReports, reportSent, storedClientErrorReports as storedReports } from "./fixtures/client-error-reports";
import { scrubProofMarker } from "./fixtures/scrub-proof-marker";

/**
 * The website reports its own errors to POST /api/errors, signed in or not, and the server keeps them.
 * Each test throws an error carrying a unique marker, finds the stored report by it, then deletes it.
 */

test.describe("website error reporting", () => {
  test("a signed-out visitor's uncaught error is stored without a user", async ({ page, api }) => {
    const marker = scrubProofMarker("browser-uncaught");
    await page.goto("/login");
    await page.waitForLoadState("domcontentloaded");

    const sent = reportSent(page);
    await page.evaluate((message) => {
      setTimeout(() => {
        throw new Error(message);
      }, 0);
    }, marker);
    expect((await sent).status()).toBe(204);

    try {
      const [report, ...others] = await storedReports(api, marker);
      expect(others).toEqual([]);
      expect(report).toMatchObject({ user_id: null, platform: "web", kind: "uncaught", screen: "/login" });
      expect(report.message).toContain(marker);
    } finally {
      await deleteReports(api, marker);
    }
  });

  test("a signed-in user's unhandled rejection is stored under their account", async ({ authedPage, api }) => {
    const marker = scrubProofMarker("browser-rejection");
    const me = (await (await api.get("/users/me")).json()) as { id: string };

    const sent = reportSent(authedPage);
    await authedPage.evaluate((message) => {
      void Promise.reject(new Error(message));
    }, marker);
    expect((await sent).status()).toBe(204);

    try {
      const [report] = await storedReports(api, marker);
      expect(report).toMatchObject({ user_id: me.id, platform: "web", kind: "unhandled_rejection" });
    } finally {
      await deleteReports(api, marker);
    }
  });

  test("an email in the error is scrubbed before it is stored", async ({ page, api }) => {
    const marker = scrubProofMarker("browser-scrub");
    await page.goto("/login");
    await page.waitForLoadState("domcontentloaded");

    const sent = reportSent(page);
    await page.evaluate((message) => {
      setTimeout(() => {
        throw new Error(`${message} for jane.doe@example.com`);
      }, 0);
    }, marker);
    expect((await sent).status()).toBe(204);

    try {
      const [report] = await storedReports(api, marker);
      expect(report.message).toContain("***@example.com");
      expect(report.message).not.toContain("jane.doe");
    } finally {
      await deleteReports(api, marker);
    }
  });
});
