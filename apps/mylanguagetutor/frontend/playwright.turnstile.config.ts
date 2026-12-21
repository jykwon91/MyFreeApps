import { defineMockedConfig } from "@platform/ui/test-support/mockedPlaywrightConfig";
import { TURNSTILE_TEST_SITE_KEY } from "./e2e/mocked-turnstile/constants/turnstileTestKeys";

// Its own dev server, built with a site key: with one, every practice screen shows the check, which the
// mocked suite's specs must not see. Cloudflare's published always-pass TEST key, never a real one.
export default defineMockedConfig({
  port: "5184",
  suite: "mocked-turnstile",
  env: { VITE_TURNSTILE_SITE_KEY: TURNSTILE_TEST_SITE_KEY },
});
