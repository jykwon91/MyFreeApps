import { describe, expect, it } from "vitest";
import { adviceWowIcon } from "../wow/lib/advisor/adviceWowIcon";
import type { WowIconFile } from "../wow/types/icons/wowIconFile";

/** A made-up icon map: one item (quality 2), one spell, and Tailoring's skill line (197). */
const ICONS: WowIconFile = { source: "test", build: "1", items: { "3556": [111, 2] }, spells: { "2963": 222 }, files: [], skills: { "197": 333 } };

describe("the icon an advice card or reference names", () => {
  it("is the item's icon and quality", () => {
    expect(adviceWowIcon({ kind: "item", itemId: 3556 }, ICONS)).toEqual({ fileDataId: 111, quality: expect.anything() });
  });

  it("is the spell's icon, with no quality", () => {
    expect(adviceWowIcon({ kind: "spell", spell: 2963 }, ICONS)).toEqual({ fileDataId: 222, quality: null });
  });

  it("is the profession's skill-line icon", () => {
    expect(adviceWowIcon({ kind: "profession", profession: "tailoring" }, ICONS)).toEqual({ fileDataId: 333, quality: null });
  });

  it.each([
    ["an item", { kind: "item", itemId: 1 }],
    ["a spell", { kind: "spell", spell: 1 }],
    ["a profession", { kind: "profession", profession: "alchemy" }],
  ] as const)("is null for %s the map doesn't have, so the placeholder shows", (_name, icon) => {
    expect(adviceWowIcon(icon, ICONS)).toBeNull();
  });
});
