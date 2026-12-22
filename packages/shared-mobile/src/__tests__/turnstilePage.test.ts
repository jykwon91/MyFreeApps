import { TURNSTILE_LOAD_TIMEOUT_MS, TURNSTILE_OFFLINE_ERROR_CODE, TURNSTILE_SCRIPT_URL, TURNSTILE_SELF_RETRYING_ERROR_CODES, TURNSTILE_SELF_RETRYING_ERROR_PREFIXES, TURNSTILE_TIMEOUT_ERROR_CODE } from "../constants/turnstile";
import { isSelfRetryingTurnstileError } from "../utils/isSelfRetryingTurnstileError";
import { parseTurnstileMessage } from "../utils/parseTurnstileMessage";
import { scriptLiteral } from "../utils/scriptLiteral";
import { turnstileHtml, validAction } from "../utils/turnstileHtml";
import { turnstileNavigation } from "../utils/turnstileNavigation";
import { webOrigin } from "../utils/webOrigin";

const SITE = "https://myrecipes.example.org";

describe("webOrigin", () => {
  it.each([
    ["https://myrecipes.example.org", SITE],
    ["https://MyRecipes.Example.org/", SITE],
    ["https://myrecipes.example.org/path?q#f", SITE],
    ["http://localhost:5180/x", "http://localhost:5180"],
  ])("reads %s as %s", (url, origin) => {
    expect(webOrigin(url)).toBe(origin);
  });

  it.each([
    "https://challenges.cloudflare.com@evil.example",
    "https://challenges.cloudflare.com\\evil.example",
    "javascript:alert(1)",
    "intent://scan#Intent;end",
    "ftp://files.example.org",
    "about:blank",
  ])("refuses %s", (url) => {
    expect(webOrigin(url)).toBeNull();
  });
});

describe("turnstileNavigation", () => {
  it.each([
    [SITE, true],
    [`${SITE}/`, true],
    [`${SITE}/#x`, false],
    ["https://challenges.cloudflare.com/cdn-cgi/challenge-platform/h/b/turnstile/if/ov2", false],
    ["https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", true],
    ["about:blank", false],
    ["about:srcdoc", false],
  ] as const)("loads %s inside", (url, isTopFrame) => {
    expect(turnstileNavigation(url, SITE, isTopFrame)).toBe("load");
  });

  it.each([
    "https://www.cloudflare.com/privacypolicy/",
    `${SITE}/register`,
    "https://myrecipes.example.org.evil.example/",
  ])("sends a tapped link to %s to the browser", (url) => {
    expect(turnstileNavigation(url, SITE, true)).toBe("openOutside");
  });

  it.each([
    ["https://evil.example/frame", false],
    ["https://challenges.cloudflare.com@evil.example/", true],
    ["http://insecure.example/", true],
    ["javascript:alert(1)", true],
    ["tel:5551234", true],
    ["intent://scan#Intent;end", true],
    ["file:///etc/hosts", true],
  ] as const)("drops %s", (url, isTopFrame) => {
    expect(turnstileNavigation(url, SITE, isTopFrame)).toBe("block");
  });
});

describe("parseTurnstileMessage", () => {
  it.each([
    [{ type: "ready" }, { type: "ready" }],
    [{ type: "expired" }, { type: "expired" }],
    [{ type: "token", token: "abc" }, { type: "token", token: "abc" }],
    [{ type: "error", code: "110200" }, { type: "error", code: "110200" }],
    [{ type: "error" }, { type: "error", code: "unknown" }],
  ])("reads %j", (message, parsed) => {
    expect(parseTurnstileMessage(JSON.stringify(message))).toEqual(parsed);
  });

  it.each([
    "not json",
    "null",
    '"token"',
    JSON.stringify({ type: "token" }),
    JSON.stringify({ type: "token", token: "" }),
    JSON.stringify({ type: "token", token: 42 }),
    JSON.stringify({ type: "token", token: "x".repeat(2049) }),
    JSON.stringify({ type: "navigate", url: "https://evil.example" }),
  ])("ignores %s", (data) => {
    expect(parseTurnstileMessage(data)).toBeNull();
  });
});

describe("the captcha page", () => {
  it("can't be broken out of by the site key", () => {
    const hostile = `</script><script>alert(1)</script>"\u2028`;
    const literal = scriptLiteral({ sitekey: hostile });
    expect(literal).not.toContain("</script>");
    expect(literal).not.toContain("<");
    expect(literal).not.toContain("\u2028");
    expect(JSON.parse(literal)).toEqual({ sitekey: hostile });

    const html = turnstileHtml(hostile, false);
    expect(html.match(/<script>/g)).toHaveLength(1);
    expect(html.match(/<\/script>/g)).toHaveLength(1);
  });

  it("loads Cloudflare's script explicitly, with the site key and the phone's theme, under a tight policy", () => {
    const light = turnstileHtml("0xKEY", false);
    expect(light).toContain(
      scriptLiteral({
        sitekey: "0xKEY",
        theme: "light",
        scriptUrl: TURNSTILE_SCRIPT_URL,
        loadTimeoutMs: TURNSTILE_LOAD_TIMEOUT_MS,
        offlineCode: TURNSTILE_OFFLINE_ERROR_CODE,
        timeoutCode: TURNSTILE_TIMEOUT_ERROR_CODE,
        selfRetryingCodes: TURNSTILE_SELF_RETRYING_ERROR_CODES,
        selfRetryingPrefixes: TURNSTILE_SELF_RETRYING_ERROR_PREFIXES,
      }),
    );
    expect(TURNSTILE_SCRIPT_URL).toBe("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit");
    expect(light).toContain("window.ReactNativeWebView.postMessage");
    expect(light).toMatch(/Content-Security-Policy" content="script-src 'unsafe-inline' https:\/\/challenges\.cloudflare\.com; frame-src https:\/\/challenges\.cloudflare\.com/);
    expect(turnstileHtml("0xKEY", true)).toContain('"theme":"dark"');
  });

  it("names the form the token is for, for a backend that only takes a token minted for it, and names none otherwise", () => {
    expect(turnstileHtml("0xKEY", false, "wow-chat")).toContain('"action":"wow-chat"');
    expect(turnstileHtml("0xKEY", false)).not.toContain('"action"');
    const named = runPage(true, "wow-chat");
    named.loadScript();
    expect(named.widget.action).toBe("wow-chat");
    const unnamed = runPage(true);
    unnamed.loadScript();
    expect("action" in unnamed.widget).toBe(false);
  });

  it.each(["", "has space", "a".repeat(33), 'quote"', "naïve"])("refuses the action %j, which Cloudflare would not accept, in development", (action) => {
    expect(() => turnstileHtml("0xKEY", false, action)).toThrow(/Turnstile action/);
  });

  it("leaves an action Cloudflare would refuse off in a release build, rather than crashing the check", () => {
    expect(validAction("has space", false)).toBeUndefined();
    expect(validAction("wow-chat", false)).toBe("wow-chat");
    expect(validAction(undefined, false)).toBeUndefined();
  });

  it("takes an action of letters, digits, underscore and dash up to 32 characters", () => {
    expect(turnstileHtml("0xKEY", false, "a".repeat(32))).toContain('"action"');
    expect(turnstileHtml("0xKEY", false, "Wow_chat-2")).toContain('"action":"Wow_chat-2"');
  });
});

interface PageHarness {
  posted: unknown[];
  widget: Record<string, (...args: unknown[]) => void>;
  loadScript: () => void;
  goOffline: () => void;
  goOnline: () => void;
}

/** Runs the page's own script against stand-ins for the WebView's window, with the clock under the test's control. */
function runPage(onLine: boolean, action?: string): PageHarness {
  const posted: unknown[] = [];
  const listeners: Record<string, () => void> = {};
  const script: { onload?: () => void; onerror?: () => void; src?: string } = {};
  const widget: Record<string, (...args: unknown[]) => void> = {};
  const body = turnstileHtml("0xKEY", false, action).match(/<script>([\s\S]*)<\/script>/)?.[1] ?? "";
  const window = {
    ReactNativeWebView: { postMessage: (data: string) => posted.push(JSON.parse(data)) },
    turnstile: { render: (_selector: string, options: Record<string, (...args: unknown[]) => void>) => Object.assign(widget, options) },
    addEventListener: (name: string, listener: () => void) => {
      listeners[name] = listener;
    },
  };
  const document = { createElement: () => script, head: { appendChild: () => undefined } };
  new Function("window", "document", "navigator", "setTimeout", "clearTimeout", body)(window, document, { onLine }, setTimeout, clearTimeout);
  return { posted, widget, loadScript: () => script.onload?.(), goOffline: () => listeners.offline?.(), goOnline: () => listeners.online?.() };
}

describe("the captcha page's own report that the widget never came up", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("says the phone is offline as soon as the widget is rendered", () => {
    const page = runPage(false);
    page.loadScript();
    expect(page.posted).toEqual([{ type: "ready" }, { type: "error", code: TURNSTILE_OFFLINE_ERROR_CODE }]);
  });

  it("says so when the phone goes offline while the widget is loading", () => {
    const page = runPage(true);
    page.loadScript();
    page.goOffline();
    expect(page.posted).toEqual([{ type: "ready" }, { type: "error", code: TURNSTILE_OFFLINE_ERROR_CODE }]);
  });

  it("says so when nothing comes back in time", () => {
    const page = runPage(true);
    page.loadScript();
    jest.advanceTimersByTime(TURNSTILE_LOAD_TIMEOUT_MS - 1);
    expect(page.posted).toEqual([{ type: "ready" }]);
    jest.advanceTimersByTime(1);
    expect(page.posted).toEqual([{ type: "ready" }, { type: "error", code: TURNSTILE_TIMEOUT_ERROR_CODE }]);
  });

  it("stays quiet once there is a token, even if the phone then drops offline", () => {
    const page = runPage(true);
    page.loadScript();
    page.widget.callback("token-1");
    page.goOffline();
    jest.advanceTimersByTime(TURNSTILE_LOAD_TIMEOUT_MS * 2);
    expect(page.posted).toEqual([{ type: "ready" }, { type: "token", token: "token-1" }]);
  });

  it("waits as long as a person takes over the checkbox once it is showing", () => {
    const page = runPage(true);
    page.loadScript();
    page.widget["before-interactive-callback"]();
    jest.advanceTimersByTime(TURNSTILE_LOAD_TIMEOUT_MS * 10);
    expect(page.posted).toEqual([{ type: "ready" }]);
  });

  it("reports Cloudflare's own error once, not also a timeout", () => {
    const page = runPage(true);
    page.loadScript();
    page.widget["error-callback"](110200);
    jest.advanceTimersByTime(TURNSTILE_LOAD_TIMEOUT_MS * 2);
    expect(page.posted).toEqual([{ type: "ready" }, { type: "error", code: "110200" }]);
  });

  it("takes its message back when the checkbox shows after it already said the widget didn't load", () => {
    const page = runPage(true);
    page.loadScript();
    jest.advanceTimersByTime(TURNSTILE_LOAD_TIMEOUT_MS);
    page.widget["before-interactive-callback"]();
    expect(page.posted).toEqual([{ type: "ready" }, { type: "error", code: TURNSTILE_TIMEOUT_ERROR_CODE }, { type: "ready" }]);
  });

  it("takes its message back when the connection returns, and waits for the widget again", () => {
    const page = runPage(true);
    page.loadScript();
    page.goOffline();
    page.goOnline();
    expect(page.posted).toEqual([{ type: "ready" }, { type: "error", code: TURNSTILE_OFFLINE_ERROR_CODE }, { type: "ready" }]);
    jest.advanceTimersByTime(TURNSTILE_LOAD_TIMEOUT_MS);
    expect(page.posted.at(-1)).toEqual({ type: "error", code: TURNSTILE_TIMEOUT_ERROR_CODE });
  });

  it("ignores the connection returning when it hadn't said offline", () => {
    const page = runPage(true);
    page.loadScript();
    page.goOnline();
    expect(page.posted).toEqual([{ type: "ready" }]);
  });

  it("starts no timer when the phone is already offline", () => {
    const page = runPage(false);
    page.loadScript();
    expect(jest.getTimerCount()).toBe(0);
  });

  it.each(["110600", "300030", "600010", "110200", "200500", "unknown"])(
    "keeps waiting after error %s exactly when the widget gets past it on its own",
    (code) => {
      const page = runPage(true);
      page.loadScript();
      page.widget["error-callback"](code);
      jest.advanceTimersByTime(TURNSTILE_LOAD_TIMEOUT_MS);
      const timedOut = page.posted.some((message) => JSON.stringify(message) === JSON.stringify({ type: "error", code: TURNSTILE_TIMEOUT_ERROR_CODE }));
      expect(timedOut).toBe(isSelfRetryingTurnstileError(code));
    },
  );
});
