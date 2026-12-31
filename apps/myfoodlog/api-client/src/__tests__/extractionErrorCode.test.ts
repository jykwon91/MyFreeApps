import { describe, expect, it } from "vitest";
import { EXTRACTION_ERROR_CODE } from "../constants/extractionErrorCode";
import { extractionErrorCodeOf } from "../utils/extractionErrorCodeOf";
import { isRetryableExtractionError } from "../utils/isRetryableExtractionError";

const failure = (detail: unknown) => ({ status: 503, data: { detail } });

describe("extractionErrorCodeOf", () => {
  it.each(Object.values(EXTRACTION_ERROR_CODE))("reads %s", (code) => {
    expect(extractionErrorCodeOf(failure({ code, message: "m" }))).toBe(code);
  });

  it.each([
    ["a code of another endpoint", failure({ code: "record_deleted", message: "m" })],
    ["a validation error list", failure([{ loc: ["body", "transcript"], msg: "too long" }])],
    ["a plain message", failure("Not Found")],
    ["a body that isn't an object", { status: 502, data: "Bad Gateway" }],
    ["no response", { status: undefined, data: "Network Error" }],
    ["a code that isn't text", failure({ code: 7 })],
    ["null", null],
    ["a string", "boom"],
  ])("is null for %s", (_label, error) => {
    expect(extractionErrorCodeOf(error)).toBeNull();
  });
});

describe("isRetryableExtractionError", () => {
  it("retries only what a later try can fix for free: a bad reply was billed, so it is not retried", () => {
    const retryable = Object.values(EXTRACTION_ERROR_CODE).filter(isRetryableExtractionError);

    expect(retryable.sort()).toEqual(["extraction_rate_limited", "extraction_unavailable"]);
    expect(isRetryableExtractionError(EXTRACTION_ERROR_CODE.BAD_REPLY)).toBe(false);
  });
});
