import { WOW_CLASSES, type WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { CHANGE_CATEGORIES } from "@mygamingassistant/api-client/wow/data/changes/changeCategories";
import { TALENT_PICK_PARAM } from "@mygamingassistant/api-client/wow/data/talents/talentConfig";
import { loadChangeRows } from "@mygamingassistant/api-client/wow/lib/changes/loadChangeRows";
import { classToolLinks } from "@mygamingassistant/api-client/wow/lib/classes/classToolLinks";
import { loadSpellbookClass } from "@mygamingassistant/api-client/wow/lib/spellbook/loadSpellbookClass";
import { talentHref } from "@mygamingassistant/api-client/wow/lib/spellbook/spellbookLinks";
import { findTalentPosition } from "@mygamingassistant/api-client/wow/lib/talents/findTalentPosition";
import { loadTalentClass } from "@mygamingassistant/api-client/wow/lib/talents/loadTalentClass";
import type { TalentClassData } from "@mygamingassistant/api-client/wow/types/talents/talentClassData";
import { wowPhoneHref } from "../src/utils/wowPhoneHref";

/** Every link into the calculator names a talent the class has: none leads to a calculator with nothing picked. */
const trees = new Map<WowClassId, TalentClassData>();

/** The class and talent id a link into the calculator names. */
function target(href: string): { classId: WowClassId; talent: string | null } {
  const url = new URL(href, "https://example.test");
  return { classId: url.pathname.split("/").pop() as WowClassId, talent: url.searchParams.get(TALENT_PICK_PARAM) };
}

function pointsAt(href: string) {
  const { classId, talent } = target(href);
  return findTalentPosition(trees.get(classId)!.trees, talent);
}

beforeAll(async () => {
  for (const { id } of WOW_CLASSES) trees.set(id, await loadTalentClass(id));
});

describe("the links into the talent calculator", () => {
  it("the spellbook's talent links each name a talent of their class", async () => {
    let checked = 0;
    for (const { id } of WOW_CLASSES) {
      for (const spell of (await loadSpellbookClass(id)).spells) {
        if (spell.talent === null) continue;
        checked += 1;
        expect({ spell: spell.name, at: pointsAt(talentHref(id, spell.talent)) }).toEqual({ spell: spell.name, at: expect.objectContaining({ tree: expect.any(Number) }) });
        expect(wowPhoneHref(talentHref(id, spell.talent))).not.toBeNull();
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("the Changes feed's talent links each name a talent of their class", async () => {
    const hrefs = (await Promise.all(CHANGE_CATEGORIES.map((category) => loadChangeRows(category)))).flat().flatMap((entry) => (entry.href?.includes("/talents/") ? [entry.href] : []));
    expect(hrefs.length).toBeGreaterThan(0);
    expect(hrefs.filter((href) => pointsAt(href) === null)).toEqual([]);
  });

  it("each class's tools row opens its own calculator", () => {
    for (const wowClass of WOW_CLASSES) {
      const row = classToolLinks(wowClass).find((link) => link.href.includes("/talents/"))!;
      expect(target(row.href).classId).toBe(wowClass.id);
      expect(wowPhoneHref(row.href)).toBe(row.href);
    }
  });

  it("another class's talent opens nothing picked", () => {
    const [{ talents }] = trees.get("warlock")!.trees;
    expect(findTalentPosition(trees.get("mage")!.trees, String(talents[0].id))).toBeNull();
    expect(findTalentPosition(trees.get("mage")!.trees, "12abc")).toBeNull();
  });
});
