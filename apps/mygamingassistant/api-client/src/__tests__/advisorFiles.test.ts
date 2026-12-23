import { describe, expect, it } from "vitest";
import { PROFESSIONS_FILE, SYNDICATOR_FILE } from "../testSupport/advisorFiles";
import { addUpload } from "../wow/lib/advisor/readUpload";
import { NO_UPLOADS } from "../wow/lib/advisor/uploadsStore";
import { parseSavedVariables } from "../wow/lib/savedVariables/parseSavedVariables";

describe("parseSavedVariables", () => {
  it("reads literals, lists with comments and escapes", () => {
    expect(parseSavedVariables('A = { 1, -2.5, "a\\"b\\n", true, nil, -- [5]\n }\nB = { x = 1 }')).toEqual({
      A: [1, -2.5, 'a"b\n', true, null],
      B: { x: 1 },
    });
  });

  it("runs nothing: code is an error", () => {
    expect(() => parseSavedVariables("A = os.exit()")).toThrow("Not a SavedVariables file");
    expect(() => parseSavedVariables("print(1)")).toThrow("Not a SavedVariables file");
    expect(() => parseSavedVariables(`A = ${"{".repeat(100)}`)).toThrow("Not a SavedVariables file");
  });
});

describe("addUpload", () => {
  it("counts the character's items by where they are, and which aren't bound", () => {
    const { bags } = addUpload(NO_UPLOADS, SYNDICATOR_FILE, 5000, "test character 1");
    expect(bags["test character 1"]).toEqual({
      character: "Test Character 1",
      savedAt: 5000,
      items: {
        14342: { bags: 3, bank: 2, mail: 0, auctions: 5, unbound: 5 },
        100: { bags: 1, bank: 0, mail: 1, auctions: 0, unbound: 1 },
      },
    });
  });

  it("says which characters the file has when yours isn't one", () => {
    expect(() => addUpload(NO_UPLOADS, SYNDICATOR_FILE, 1, "Other Person")).toThrow("has Test Character 1");
  });

  it("reads known recipes and cooldown readings from MGA Professions, keeping the bags", () => {
    const uploads = addUpload(addUpload(NO_UPLOADS, SYNDICATOR_FILE, 1, "Test Character 1"), PROFESSIONS_FILE, 2, "Test Character 1");
    expect(uploads.bags["test character 1"]).toBeDefined();
    expect(uploads.log).toEqual({ savedAt: 2, known: [18560], cooldowns: { "test character 1": { 18560: { readyAt: 200, seenAt: 100 } } } });
  });

  it("refuses any other file", () => {
    expect(() => addUpload(NO_UPLOADS, "Other = {}", 1, "Test Character 1")).toThrow("isn't Syndicator.lua");
  });
});
