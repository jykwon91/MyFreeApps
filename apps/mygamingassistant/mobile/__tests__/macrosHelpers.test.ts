import { shownMacroClass } from "../src/utils/shownMacroClass";
import { MACRO_STEPS } from "@mygamingassistant/api-client/wow/data/macros/macroTemplates";
import { ALL_MACRO_CLASSES } from "@mygamingassistant/api-client/wow/data/macros/macroClassFilter";
import { ALL_MACROS, macroClassGroups } from "@mygamingassistant/api-client/wow/lib/macros/macroCatalog";
import { MACRO_MESSAGES } from "../src/constants/wowMacros";
import { macroListRows } from "../src/utils/macroListRows";
import { macrosView } from "../src/utils/macrosView";
import { phoneMacroSteps } from "../src/utils/phoneMacroSteps";

describe("which Macros list the address asks for", () => {
  it.each([
    ["", "class"],
    ["view=class", "class"],
    ["view=hover", "hover"],
    ["view=tag&class=mage", "tag"],
    ["view=addons", "class"],
    ["class=mage", "class"],
  ])("%j shows %s", (query, view) => {
    expect(macrosView(new URLSearchParams(query))).toBe(view);
  });
});

describe("the macros as one list", () => {
  it("heads each class and kind when there are several classes, and keeps every macro", () => {
    const rows = macroListRows(macroClassGroups(ALL_MACRO_CLASSES));
    expect(rows.filter((row) => row.type === "class")).toHaveLength(9);
    expect(rows.slice(0, 3).map((row) => row.type)).toEqual(["class", "kind", "macro"]);
    expect(rows.filter((row) => row.type === "macro")).toHaveLength(ALL_MACROS.length);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
  });

  it("leaves the class heading out when one class is picked", () => {
    const rows = macroListRows(macroClassGroups("warlock"));
    expect(rows.some((row) => row.type === "class")).toBe(false);
    expect(rows[0].type).toBe("kind");
  });
});

describe("how to make a macro, from a phone", () => {
  it("swaps only the step that assumes the game is on this device", () => {
    const steps = phoneMacroSteps();
    expect(steps).toHaveLength(MACRO_STEPS.length);
    expect(steps).toContain(MACRO_MESSAGES.pasteStep);
    expect(steps.filter((step, index) => step !== MACRO_STEPS[index].text)).toEqual([MACRO_MESSAGES.pasteStep]);
  });
});

describe("the class the macros are shown for", () => {
  it("is the one picked, or every class when the one picked has no macros", () => {
    expect(shownMacroClass("mage", ["druid", "mage"])).toBe("mage");
    expect(shownMacroClass("all", ["druid"])).toBe("all");
    expect(shownMacroClass("rogue", ["druid", "mage"])).toBe("all");
  });
});
