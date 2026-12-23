import { describe, expect, it } from "vitest";
import { ADVISOR_FILE_MAX_BYTES } from "../wow/data/advisor/advisorConfig";
import { ADVISOR_FILE_COPY } from "../wow/data/advisor/advisorFileCopy";
import { addUploadText } from "../wow/lib/advisor/addUploadText";
import { addUpload } from "../wow/lib/advisor/readUpload";
import { NO_UPLOADS } from "../wow/lib/advisor/uploadsStore";
import { uploadNameProblem, uploadSizeProblem, uploadTextProblem } from "../wow/lib/advisor/uploadFileProblem";
import { parseSavedVariables } from "../wow/lib/savedVariables/parseSavedVariables";
import { LuaParseError } from "../wow/lib/savedVariables/luaParseError";
import { UploadProblem } from "../wow/types/advisor/uploadProblem";
import { SYNDICATOR_FILE, TEST_CHARACTER } from "../testSupport/advisorFiles";

describe("uploadNameProblem", () => {
  it("accepts a .lua file in any case, and nothing else", () => {
    expect(uploadNameProblem("Syndicator.lua")).toBeNull();
    expect(uploadNameProblem("MGAPROFESSIONS.LUA")).toBeNull();
    expect(uploadNameProblem("Syndicator.lua.bak")).toBe(ADVISOR_FILE_COPY.notLua);
    expect(uploadNameProblem("photo.jpg")).toBe(ADVISOR_FILE_COPY.notLua);
    expect(uploadNameProblem("")).toBe(ADVISOR_FILE_COPY.notLua);
  });
});

describe("uploadSizeProblem", () => {
  it("accepts up to the limit, refuses empty, over it, and sizes that make no sense", () => {
    expect(uploadSizeProblem(1)).toBeNull();
    expect(uploadSizeProblem(ADVISOR_FILE_MAX_BYTES)).toBeNull();
    expect(uploadSizeProblem(ADVISOR_FILE_MAX_BYTES + 1)).toBe(ADVISOR_FILE_COPY.tooBig);
    expect(uploadSizeProblem(0)).toBe(ADVISOR_FILE_COPY.empty);
    expect(uploadSizeProblem(-1)).toBe(ADVISOR_FILE_COPY.tooBig);
    expect(uploadSizeProblem(Number.NaN)).toBe(ADVISOR_FILE_COPY.tooBig);
    expect(uploadSizeProblem(Number.POSITIVE_INFINITY)).toBe(ADVISOR_FILE_COPY.tooBig);
  });
});

describe("uploadTextProblem", () => {
  it("accepts a real file's text", () => {
    expect(uploadTextProblem(SYNDICATOR_FILE)).toBeNull();
  });

  it("refuses empty or blank text", () => {
    expect(uploadTextProblem("")).toBe(ADVISOR_FILE_COPY.empty);
    expect(uploadTextProblem(" \n\t ")).toBe(ADVISOR_FILE_COPY.empty);
  });

  it("refuses binary data: a NUL byte, or bytes that weren't UTF-8 (read as the replacement character)", () => {
    expect(uploadTextProblem("A = {}\u0000")).toBe(ADVISOR_FILE_COPY.notText);
    expect(uploadTextProblem(new TextDecoder().decode(new Uint8Array([0x41, 0x20, 0x3d, 0x20, 0xff, 0xfe])))).toBe(ADVISOR_FILE_COPY.notText);
  });
});

describe("parseSavedVariables on hostile files", () => {
  const FAILS = "Not a SavedVariables file";

  it("reads a valid file", () => {
    expect(Object.keys(parseSavedVariables(SYNDICATOR_FILE))).toEqual(["SYNDICATOR_DATA"]);
  });

  it("reads an empty file as no variables", () => {
    expect(parseSavedVariables("")).toEqual({});
    expect(parseSavedVariables("-- nothing here\n")).toEqual({});
  });

  it("refuses a file cut off anywhere in the middle", () => {
    const cuts = [10, 40, 120, SYNDICATOR_FILE.length - 8];
    for (const cut of cuts) expect(() => parseSavedVariables(SYNDICATOR_FILE.slice(0, cut))).toThrow(FAILS);
  });

  it("refuses an unterminated string, also with a trailing backslash", () => {
    expect(() => parseSavedVariables('A = "abc')).toThrow(FAILS);
    expect(() => parseSavedVariables('A = "abc\\')).toThrow(FAILS);
  });

  it("reads a 20 MB string without overflowing the stack (the old regex threw RangeError here under Node)", () => {
    expect(parseSavedVariables(`A = "${"a".repeat(20_000_000)}"`).A).toHaveLength(20_000_000);
  });

  // The old regex read this fine under Node; it is kept so a regex-based rewrite of the scan can't bring the stack overflow back.
  it("reads a string of two million escapes", () => {
    expect(parseSavedVariables(`A = "${"\\n".repeat(2_000_000)}"`).A).toHaveLength(2_000_000);
  });

  it("reads a million entries and a million comment lines", () => {
    expect(parseSavedVariables(`A = {${"1,".repeat(1_000_000)}}`).A).toHaveLength(1_000_000);
    expect(parseSavedVariables(`A = {${"-- c\n".repeat(1_000_000)}}`).A).toEqual([]);
  });

  it("reads tables nested to its limit of 64, and refuses one more", () => {
    expect(() => parseSavedVariables(`A = ${"{".repeat(64)}${"}".repeat(64)}`)).not.toThrow();
    expect(() => parseSavedVariables(`A = ${"{".repeat(65)}${"}".repeat(65)}`)).toThrow(FAILS);
  });

  it("refuses tables nested past its limit and a name that never ends", () => {
    expect(() => parseSavedVariables(`A = ${"{".repeat(100_000)}`)).toThrow(FAILS);
    expect(() => parseSavedVariables("a".repeat(1_000_000))).toThrow(FAILS);
  });

  it("refuses code, calls and non-text that got through as characters", () => {
    expect(() => parseSavedVariables("A = (function() end)()")).toThrow(FAILS);
    expect(() => parseSavedVariables("A = ��")).toThrow(FAILS);
  });

  it("keeps a __proto__ key as plain data", () => {
    const file = parseSavedVariables('A = { ["__proto__"] = { x = 1 } }');
    expect(Object.getPrototypeOf(file.A)).toBe(Object.prototype);
    expect(({} as { x?: number }).x).toBeUndefined();
  });
});

describe("addUpload's problems", () => {
  it("are UploadProblems when the file is the wrong addon's or has not this character", () => {
    expect(() => addUpload(NO_UPLOADS, "Other = {}", 1, TEST_CHARACTER)).toThrow(UploadProblem);
    expect(() => addUpload(NO_UPLOADS, SYNDICATOR_FILE, 1, "Test Character 2")).toThrow(UploadProblem);
  });

  it("say who the file has and what to do in the game when it has not this character", () => {
    const problem = (() => {
      try {
        addUpload(NO_UPLOADS, SYNDICATOR_FILE, 1, "Test Character 2");
      } catch (error) {
        return error as UploadProblem;
      }
      throw new Error("no problem was thrown");
    })();
    // The website shows the message alone, so it is the one it always was.
    expect(problem.message).toBe("That Syndicator file has no Test Character 2 (it has Test Character 1).");
    expect(problem.nextStep).toBe("In the game, log in on Test Character 2, open your bank and type /reload, then pick the file again.");
  });

  it("are LuaParseErrors, not UploadProblems, when the file isn't SavedVariables at all, so callers tell them apart by type", () => {
    expect(() => addUpload(NO_UPLOADS, "print(1)", 1, TEST_CHARACTER)).toThrow(LuaParseError);
    expect(() => addUpload(NO_UPLOADS, "print(1)", 1, TEST_CHARACTER)).not.toThrow(UploadProblem);
  });
});

describe("addUploadText", () => {
  it("turns every way the file is wrong into words to show", () => {
    expect(() => addUploadText(NO_UPLOADS, "", 1, TEST_CHARACTER)).toThrow(ADVISOR_FILE_COPY.empty);
    expect(() => addUploadText(NO_UPLOADS, "A = {}\u0000", 1, TEST_CHARACTER)).toThrow(ADVISOR_FILE_COPY.notText);
    expect(() => addUploadText(NO_UPLOADS, SYNDICATOR_FILE.slice(0, 100), 1, TEST_CHARACTER)).toThrow(ADVISOR_FILE_COPY.notSavedVariables);
    expect(() => addUploadText(NO_UPLOADS, "Other = {}", 1, TEST_CHARACTER)).toThrow("isn't Syndicator.lua");
  });

  it("adds a good file as addUpload does", () => {
    expect(addUploadText(NO_UPLOADS, SYNDICATOR_FILE, 7, TEST_CHARACTER)).toEqual(addUpload(NO_UPLOADS, SYNDICATOR_FILE, 7, TEST_CHARACTER));
  });
});
