import { describe, expect, it } from "vitest";
import { addUpload } from "../wow/lib/advisor/readUpload";
import { NO_UPLOADS } from "../wow/lib/advisor/uploadsStore";
import { parseSavedVariables } from "../wow/lib/savedVariables/parseSavedVariables";

// Made up: the shape the game writes, with nobody's data.
const SYNDICATOR = `
SYNDICATOR_DATA = {
["Characters"] = {
["Testy Tester-Realm"] = {
["details"] = { ["character"] = "Testy Tester" },
["bags"] = {
{ { ["itemID"] = 14342, ["itemCount"] = 3 }, {}, { ["itemID"] = 100, ["itemCount"] = 1, ["isBound"] = true }, -- [3]
}, },
["bank"] = {},
["bankTabs"] = { { ["slots"] = { { ["itemID"] = 14342, ["itemCount"] = 2 } } } },
["mail"] = { { ["itemID"] = 100, ["itemCount"] = 1 } },
["auctions"] = { { ["itemID"] = 14342, ["itemCount"] = 5 } },
},
},
}
`;

const ADDON = `
MGAProfessionsSettings = {
["known"] = { [18560] = true, [1] = false },
["cooldowns"] = { ["Player-1"] = { ["name"] = "Testy Tester", ["spells"] = { [18560] = { ["readyAt"] = 200, ["seenAt"] = 100 } } } },
}
`;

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
    const { bags } = addUpload(NO_UPLOADS, SYNDICATOR, 5000, "testy tester");
    expect(bags["testy tester"]).toEqual({
      character: "Testy Tester",
      savedAt: 5000,
      items: {
        14342: { bags: 3, bank: 2, mail: 0, auctions: 5, unbound: 5 },
        100: { bags: 1, bank: 0, mail: 1, auctions: 0, unbound: 1 },
      },
    });
  });

  it("says which characters the file has when yours isn't one", () => {
    expect(() => addUpload(NO_UPLOADS, SYNDICATOR, 1, "Other Person")).toThrow("has Testy Tester");
  });

  it("reads known recipes and cooldown readings from MGA Professions, keeping the bags", () => {
    const uploads = addUpload(addUpload(NO_UPLOADS, SYNDICATOR, 1, "Testy Tester"), ADDON, 2, "Testy Tester");
    expect(uploads.bags["testy tester"]).toBeDefined();
    expect(uploads.log).toEqual({ savedAt: 2, known: [18560], cooldowns: { "testy tester": { 18560: { readyAt: 200, seenAt: 100 } } } });
  });

  it("refuses any other file", () => {
    expect(() => addUpload(NO_UPLOADS, "Other = {}", 1, "Testy Tester")).toThrow("isn't Syndicator.lua");
  });
});
