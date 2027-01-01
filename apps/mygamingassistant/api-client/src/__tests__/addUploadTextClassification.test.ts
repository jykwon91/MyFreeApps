import { describe, expect, it, vi } from "vitest";
import { ADVISOR_FILE_COPY } from "../wow/data/advisor/advisorFileCopy";
import { addUploadText } from "../wow/lib/advisor/addUploadText";
import { NO_UPLOADS } from "../wow/lib/advisor/uploadsStore";
import { LuaParseError } from "../wow/lib/savedVariables/luaParseError";
import { parseSavedVariables } from "../wow/lib/savedVariables/parseSavedVariables";
import { UploadProblem } from "../wow/types/advisor/uploadProblem";

vi.mock("../wow/lib/savedVariables/parseSavedVariables", () => ({ parseSavedVariables: vi.fn() }));

describe("addUploadText's classification", () => {
  it("goes by the parser's error type, so rewording its message changes nothing", () => {
    vi.mocked(parseSavedVariables).mockImplementationOnce(() => {
      throw new LuaParseError("some entirely different words");
    });
    expect(() => addUploadText(NO_UPLOADS, "A = 1", 1, "Test Character 1")).toThrow(new UploadProblem(ADVISOR_FILE_COPY.notSavedVariables));
  });

  it("leaves an error of any other type, even with the old message, for the caller to report", () => {
    const bug = new TypeError("Not a SavedVariables file (at character 0)");
    vi.mocked(parseSavedVariables).mockImplementationOnce(() => {
      throw bug;
    });
    expect(() => addUploadText(NO_UPLOADS, "A = 1", 1, "Test Character 1")).toThrow(bug);
  });
});
