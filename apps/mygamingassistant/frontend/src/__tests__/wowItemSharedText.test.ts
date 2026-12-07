import { dropMobNote, dropMobsHeading } from "@mygamingassistant/api-client/wow/lib/itemPages/dropListText";
import { itemBrowserCountText } from "@mygamingassistant/api-client/wow/lib/itemBrowser/itemBrowserCountText";
import { itemBrowserHref } from "@mygamingassistant/api-client/wow/lib/itemBrowser/itemBrowserHref";
import { itemHeaderLine } from "@mygamingassistant/api-client/wow/lib/itemPages/itemHeaderLine";
import { VENDORS_FIRST, VENDORS_MAX } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageConfig";
import { vendorListParts } from "@mygamingassistant/api-client/wow/lib/itemPages/vendorListParts";
import { describe, expect, it } from "vitest";

describe("the wording the website and the phone share", () => {
  it("counts items", () => {
    expect(itemBrowserCountText(1)).toBe("1 item");
    expect(itemBrowserCountText(0)).toBe("0 items");
    expect(itemBrowserCountText(10495)).toBe("10,495 items");
  });

  it("links to the list with a search, or bare when it is blank", () => {
    expect(itemBrowserHref("Lionheart Helm")).toBe("/wow-forever/items?q=Lionheart%20Helm");
    expect(itemBrowserHref("  ")).toBe("/wow-forever/items");
  });

  it("heads a drop list by how many mobs and what the player can farm", () => {
    expect(dropMobsHeading(1, 1, null)).toBe("Drops from");
    expect(dropMobsHeading(4, 4, null)).toBe("Drops from 4 mobs, best to farm first");
    expect(dropMobsHeading(4, 0, 20)).toBe("Drops from 4 mobs, none you can farm at level 20 yet");
    expect(dropMobsHeading(4, 2, 20)).toBe("Drops from 4 mobs, highest drop chance you can farm at level 20 first");
  });

  it("notes a mob too high for the player, and nothing when the player's level is unknown", () => {
    expect(dropMobNote({ kind: "farm" } as never, true, 20)).toContain("20");
    expect(dropMobNote({ kind: "farm" } as never, true, null)).toBe("");
  });

  it("describes an item under its name, leaving out a level of 0", () => {
    const line = itemHeaderLine({ quality: "epic", slot: "trinket", itemType: "", itemLevel: 58, requiredLevel: 52 } as never);
    expect(line).toBe("Epic · Trinket · item level 58 · requires level 52");
    expect(itemHeaderLine({ quality: "epic", slot: "trinket", itemType: "", itemLevel: 58, requiredLevel: 0 } as never)).not.toContain("requires");
  });

  it("shows three vendors first, then up to thirty, and sets the other faction's apart", () => {
    const mk = (id: number, faction: "A" | "H" | "B") => ({ npcId: id, name: `V${id}`, faction, zoneId: 1, limited: false }) as never;
    const vendors = [...Array.from({ length: 40 }, (_, i) => mk(i, "A")), mk(100, "H")];
    const collapsed = vendorListParts(vendors, "A", null, false);
    expect(collapsed.shown).toHaveLength(VENDORS_FIRST);
    expect(vendorListParts(vendors, "A", null, true).shown).toHaveLength(VENDORS_MAX);
    expect(collapsed.other).toHaveLength(1);
  });
});
