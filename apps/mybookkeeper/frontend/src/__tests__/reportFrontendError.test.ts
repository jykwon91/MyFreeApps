import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLIENT_ERROR_MESSAGE_MAX_LENGTH,
  CLIENT_ERROR_STACK_MAX_LENGTH,
} from "@platform/core/constants/clientErrors";
import { FRONTEND_ERRORS_PATH, FRONTEND_ERRORS_PER_PAGE_MAX } from "@/shared/lib/frontend-error-constants";
import {
  installFrontendErrorReporting,
  reportFrontendError,
  resetFrontendErrorReporting,
  setReportedScreen,
} from "@/shared/lib/report-frontend-error";
import { TOKEN_STORAGE_KEY } from "@/shared/lib/session-storage-keys";

const fetchMock = vi.fn();

function sentBodies(): Record<string, unknown>[] {
  return fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string) as Record<string, unknown>);
}

function sentHeaders(): Record<string, string> {
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return init.headers as Record<string, string>;
}

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", fetchMock);
  localStorage.clear();
  resetFrontendErrorReporting();
  window.history.pushState({}, "", "/invite/secret-token");
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  resetFrontendErrorReporting();
});

describe("reportFrontendError", () => {
  it("sends a signed-out error without an Authorization header", () => {
    setReportedScreen("/invite/:token");
    reportFrontendError({ kind: "handled", message: "Captcha failed" });

    expect(fetchMock).toHaveBeenCalledWith(FRONTEND_ERRORS_PATH, expect.objectContaining({ method: "POST" }));
    // The server refuses any other body: one a page on another site could post with no CORS preflight.
    expect(sentHeaders()["Content-Type"]).toBe("application/json");
    expect(sentHeaders().Authorization).toBeUndefined();
    expect(sentBodies()[0]).toEqual({
      platform: "web",
      kind: "handled",
      message: "Captcha failed",
      screen: "/invite/:token",
      occurred_at: expect.any(String),
    });
  });

  it("never sends the address, which can carry a token", () => {
    reportFrontendError({ kind: "handled", message: "No route yet" });
    setReportedScreen("/invite/secret-token?x=1");
    reportFrontendError({ kind: "handled", message: "Not a pattern" });

    for (const body of sentBodies()) {
      expect(body.screen).toBeUndefined();
      expect(JSON.stringify(body)).not.toContain("secret-token");
    }
  });

  it("names the signed-in account with its token", () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, "the-token");

    reportFrontendError({ kind: "handled", message: "x" });

    expect(sentHeaders().Authorization).toBe("Bearer the-token");
  });

  it("describes the error and puts the description in front", () => {
    const error = new TypeError("bad");
    reportFrontendError({ kind: "handled", description: "Couldn't load", error, tags: { component: "ErrorBoundary" } });

    expect(sentBodies()[0]).toMatchObject({
      message: "Couldn't load: TypeError: bad",
      tags: { component: "ErrorBoundary" },
    });
    expect(sentBodies()[0].stack).toContain("bad");
  });

  it("cuts the message and stack to what the server accepts", () => {
    const error = new Error("m".repeat(CLIENT_ERROR_MESSAGE_MAX_LENGTH + 50));
    error.stack = "s".repeat(CLIENT_ERROR_STACK_MAX_LENGTH + 50);
    reportFrontendError({ kind: "uncaught", error });

    const [body] = sentBodies();
    expect((body.message as string).length).toBe(CLIENT_ERROR_MESSAGE_MAX_LENGTH);
    expect((body.stack as string).length).toBe(CLIENT_ERROR_STACK_MAX_LENGTH);
  });

  it("doesn't send the same error twice in a row", () => {
    for (let i = 0; i < 3; i += 1) reportFrontendError({ kind: "handled", message: "render loop" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sends no more than the page's limit", () => {
    for (let i = 0; i < FRONTEND_ERRORS_PER_PAGE_MAX + 5; i += 1) reportFrontendError({ kind: "handled", message: `error ${i}` });
    expect(fetchMock).toHaveBeenCalledTimes(FRONTEND_ERRORS_PER_PAGE_MAX);
  });

  it("never throws when the send fails", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));

    expect(() => reportFrontendError({ kind: "handled", message: "x" })).not.toThrow();
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("installFrontendErrorReporting", () => {
  it("reports uncaught errors and unhandled rejections", () => {
    installFrontendErrorReporting();

    window.dispatchEvent(new ErrorEvent("error", { message: "Boom", error: new Error("Boom") }));
    window.dispatchEvent(new ErrorEvent("error", { message: "Script error." }));
    const rejection = new Event("unhandledrejection") as Event & { reason: unknown };
    rejection.reason = new Error("Promise rejected");
    window.dispatchEvent(rejection);

    const bodies = sentBodies();
    expect(bodies.map((body) => [body.kind, body.message])).toEqual([
      ["uncaught", "Error: Boom"],
      ["uncaught", "Script error."],
      ["unhandled_rejection", "Error: Promise rejected"],
    ]);
    expect(bodies[0].stack).toContain("Boom");
  });
});
