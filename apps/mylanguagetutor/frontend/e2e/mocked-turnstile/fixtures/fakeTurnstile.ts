/** A stand-in for Cloudflare's widget, so a spec decides when the check passes or fails. For E2E tests only. */
import type { Page } from "@playwright/test";
import { TURNSTILE_SCRIPT } from "../constants/turnstileTestKeys";

export const FAKE_CHECK_FRAME = "fake-turnstile-frame";

const FAKE_SCRIPT = `
  window.turnstile = {
    render(container, options) {
      const frame = document.createElement("div");
      frame.setAttribute("data-testid", "${FAKE_CHECK_FRAME}");
      frame.style.cssText = "width:300px;height:65px";
      container.appendChild(frame);
      window.__check = {
        solve: (token) => options.callback(token),
        fail: () => options["error-callback"](),
      };
      return "fake-widget";
    },
    reset() {},
    remove() {},
  };
`;

type FakeCheckWindow = Window & { __check: { solve: (token: string) => void; fail: () => unknown } };

/** Serves the fake in place of Cloudflare's script. */
export async function installFakeTurnstile(page: Page): Promise<void> {
  await page.route(TURNSTILE_SCRIPT, (route) => route.fulfill({ contentType: "text/javascript", body: FAKE_SCRIPT }));
}

/** The visitor passes the check, and Cloudflare hands back `token`. */
export async function solveCheck(page: Page, token: string): Promise<void> {
  await page.evaluate((value) => (window as unknown as FakeCheckWindow).__check.solve(value), token);
}

/** Cloudflare reports an error from the widget. */
export async function failCheck(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as FakeCheckWindow).__check.fail());
}
