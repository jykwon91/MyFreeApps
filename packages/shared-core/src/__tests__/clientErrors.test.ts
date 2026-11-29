import { describe, expect, it } from "vitest";
import {
  CLIENT_ERROR_SCREEN_PATTERN,
  DESCRIBE_ERROR_MAX_VALUES,
  REPEATED_ERROR_KEYS_MAX,
  REPEATED_ERROR_WINDOW_MS,
} from "../constants/clientErrors";
import { clientErrorRepeatKey } from "../utils/clientErrorRepeatKey";
import { createClientErrorGate } from "../utils/createClientErrorGate";
import { cutText } from "../utils/cutText";
import { describeError } from "../utils/describeError";
import { isClientErrorPlatform } from "../utils/isClientErrorPlatform";
import { routePatternOf } from "../utils/routePatternOf";
import { textIfValid } from "../utils/textIfValid";

describe("cutText", () => {
  it("leaves short text and drops empty text", () => {
    expect(cutText("abc", 5)).toBe("abc");
    expect(cutText("", 5)).toBeUndefined();
    expect(cutText(null, 5)).toBeUndefined();
  });

  it("cuts long text", () => {
    expect(cutText("abcdef", 3)).toBe("abc");
  });

  it("never leaves half of a surrogate pair", () => {
    // "😀" is two UTF-16 units; cutting at 2 would keep only its first.
    expect(cutText("a😀b", 2)).toBe("a");
    expect(cutText("a😀b", 3)).toBe("a😀");
  });
});

describe("textIfValid", () => {
  it("keeps a value the server takes and drops one it refuses", () => {
    expect(textIfValid("1.2.3", 10, /^[0-9.]+$/)).toBe("1.2.3");
    expect(textIfValid("1.2.3 beta", 20, /^[0-9.]+$/)).toBeUndefined();
    expect(textIfValid("1.2.3", 3, /^[0-9.]+$/)).toBeUndefined();
  });
});

describe("describeError", () => {
  it("describes errors, strings and other values", () => {
    expect(describeError(new TypeError("bad"))).toBe("TypeError: bad");
    expect(describeError(new Error(""))).toBe("Error");
    expect(describeError("plain")).toBe("plain");
    expect(describeError({ code: 3 })).toBe('{"code":3}');
    expect(describeError(undefined)).toBe("undefined");
  });

  it("never throws on a circular value", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(describeError(circular)).toBe("[object Object]");
  });

  it("looks at a bounded number of a huge object's values", () => {
    const huge = Object.fromEntries(Array.from({ length: 100_000 }, (_, i) => [`k${i}`, i]));
    const described = describeError(huge);
    expect(described.split(",").length).toBeLessThan(DESCRIBE_ERROR_MAX_VALUES);
  });
});

describe("isClientErrorPlatform", () => {
  it("knows the server's platforms only", () => {
    expect(isClientErrorPlatform("ios")).toBe(true);
    expect(isClientErrorPlatform("web")).toBe(true);
    expect(isClientErrorPlatform("windows")).toBe(false);
  });
});

describe("createClientErrorGate", () => {
  it("stops at its cap", () => {
    const gate = createClientErrorGate({ max: 2 });
    expect([gate.take(), gate.take(), gate.take()]).toEqual([true, true, false]);
    expect(gate.full()).toBe(true);
  });

  it("spots a repeat within the window, and not after it", () => {
    const gate = createClientErrorGate({ max: 10 });
    expect(gate.isRepeat("a", 0)).toBe(false);
    expect(gate.isRepeat("a", REPEATED_ERROR_WINDOW_MS - 1)).toBe(true);
    expect(gate.isRepeat("a", 3 * REPEATED_ERROR_WINDOW_MS)).toBe(false);
  });

  it("remembers a bounded number of errors, forgetting the oldest", () => {
    const gate = createClientErrorGate({ max: 10, keysMax: 2 });
    gate.isRepeat("a", 0);
    gate.isRepeat("b", 1);
    gate.isRepeat("c", 2);
    expect(gate.isRepeat("b", 3)).toBe(true);
    expect(gate.isRepeat("a", 4)).toBe(false);
  });

  it("uses the default bound", () => {
    const gate = createClientErrorGate({ max: 10 });
    for (let i = 0; i <= REPEATED_ERROR_KEYS_MAX; i += 1) gate.isRepeat(`k${i}`, i);
    expect(gate.isRepeat("k0", REPEATED_ERROR_KEYS_MAX + 1)).toBe(false);
  });

  it("forgets everything on reset", () => {
    const gate = createClientErrorGate({ max: 1 });
    gate.take();
    gate.isRepeat("a", 0);
    gate.reset();
    expect(gate.full()).toBe(false);
    expect(gate.isRepeat("a", 1)).toBe(false);
  });
});

describe("clientErrorRepeatKey", () => {
  it("is the kind, code and message", () => {
    const report = { platform: "web", kind: "handled", message: "m", error_code: "c", occurred_at: "" } as const;
    expect(clientErrorRepeatKey(report)).toBe("handled|c|m");
  });
});

describe("routePatternOf", () => {
  it.each([
    [["/", "invite/:token"], "/invite/:token"],
    [["/", undefined, "documents"], "/documents"],
    [["/", "admin", "/admin/users/:id"], "/admin/users/:id"],
    [[undefined, "/login"], "/login"],
    [["/"], "/"],
    [[], "/"],
    [["/", "files/*"], "/files/*"],
    [["/", "a/"], "/a"],
  ])("%j is %s", (paths, pattern) => {
    expect(routePatternOf(paths)).toBe(pattern);
    expect(CLIENT_ERROR_SCREEN_PATTERN.test(pattern)).toBe(true);
  });
});

describe("CLIENT_ERROR_SCREEN_PATTERN", () => {
  it.each(["/invite/abc?token=x", "/a#b", "/a b", "/(tabs)/home", "home"])("refuses %s", (screen) => {
    expect(CLIENT_ERROR_SCREEN_PATTERN.test(screen)).toBe(false);
  });
});
