import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FRONTEND_ERROR_MESSAGE_MAX_LENGTH,
  FRONTEND_ERROR_STACK_MAX_LENGTH,
  FRONTEND_ERRORS_PATH,
} from "@/shared/lib/frontend-error-constants";
import { installFrontendErrorReporting, reportFrontendError } from "@/shared/lib/report-frontend-error";
import { TOKEN_STORAGE_KEY } from "@/shared/lib/session-storage-keys";

const fetchMock = vi.fn();

function sentBody(): Record<string, unknown> {
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return JSON.parse(init.body as string) as Record<string, unknown>;
}

function sentHeaders(): Record<string, string> {
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return init.headers as Record<string, string>;
}

describe("reportFrontendError", () => {
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    localStorage.clear();
    window.history.pushState({}, "", "/transactions");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("sends a signed-out error without an Authorization header", () => {
    reportFrontendError({ kind: "handled", message: "Captcha failed" });

    expect(fetchMock).toHaveBeenCalledWith(FRONTEND_ERRORS_PATH, expect.objectContaining({ method: "POST" }));
    expect(sentHeaders().Authorization).toBeUndefined();
    expect(sentBody()).toEqual({
      platform: "web",
      kind: "handled",
      message: "Captcha failed",
      screen: "/transactions",
    });
  });

  it("names the signed-in account with its token", () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, "the-token");

    reportFrontendError({ kind: "handled", message: "x" });

    expect(sentHeaders().Authorization).toBe("Bearer the-token");
  });

  it("cuts the message and stack to what the server accepts", () => {
    reportFrontendError({
      kind: "uncaught",
      message: "m".repeat(FRONTEND_ERROR_MESSAGE_MAX_LENGTH + 50),
      stack: "s".repeat(FRONTEND_ERROR_STACK_MAX_LENGTH + 50),
    });

    const body = sentBody();
    expect((body.message as string).length).toBe(FRONTEND_ERROR_MESSAGE_MAX_LENGTH);
    expect((body.stack as string).length).toBe(FRONTEND_ERROR_STACK_MAX_LENGTH);
  });

  it("never throws when the send fails", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));

    expect(() => reportFrontendError({ kind: "handled", message: "x" })).not.toThrow();
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("installFrontendErrorReporting", () => {
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports uncaught errors and unhandled rejections", () => {
    installFrontendErrorReporting();

    window.dispatchEvent(new ErrorEvent("error", { message: "Boom", error: new Error("Boom") }));
    const rejection = new Event("unhandledrejection") as Event & { reason: unknown };
    rejection.reason = new Error("Promise rejected");
    window.dispatchEvent(rejection);

    const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string));
    expect(bodies.map((body) => [body.kind, body.message])).toEqual([
      ["uncaught", "Boom"],
      ["unhandled_rejection", "Promise rejected"],
    ]);
    expect(bodies[0].stack).toContain("Boom");
  });
});
