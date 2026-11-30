import { describe, expect, it } from "vitest";
import {
  unlockErrorKind,
  unlockFailureStatus,
} from "@/app/features/welcome-manuals/public-welcome-manual-unlock-error";

describe("public welcome manual unlock errors", () => {
  it("reads the response status, if there was a response", () => {
    expect(unlockFailureStatus({ response: { status: 404 } })).toBe(404);
    expect(unlockFailureStatus(new Error("network down"))).toBeUndefined();
    expect(unlockFailureStatus(null)).toBeUndefined();
  });

  it("maps the statuses the PIN form can explain", () => {
    expect(unlockErrorKind(401)).toBe("invalid");
    expect(unlockErrorKind(422)).toBe("invalid");
    expect(unlockErrorKind(429)).toBe("rate-limited");
    expect(unlockErrorKind(500)).toBe("unknown");
    expect(unlockErrorKind(undefined)).toBe("unknown");
  });
});
