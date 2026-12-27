import { filtersFromParams } from "@mygamingassistant/api-client/wow/lib/auctionHouse/auctionFilterParams";
import { NO_AUCTION_FILTERS } from "@mygamingassistant/api-client/wow/data/auctionHouse/noAuctionFilters";
import type { AuctionFilters } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionFilters";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { choiceMinimum, pickedChoice } from "@mygamingassistant/api-client/wow/lib/auctionHouse/minChoice";
import { auctionFigures } from "../src/utils/auctionFigures";
import { auctionListStatus } from "../src/utils/auctionListStatus";
import { describeActiveFilters } from "@mygamingassistant/api-client/wow/lib/auctionHouse/auctionActiveFilters";
import { auctionFilterChips, phoneAuctionFilters, withoutAuctionFilter } from "../src/utils/phoneAuctionFilters";
import { scaledTextHeight } from "../src/utils/scaledTextHeight";
import { parseNumberDraft } from "../src/utils/parseNumberDraft";

const SUPPORTED: AuctionFilters = {
  ...NO_AUCTION_FILTERS,
  query: "linen",
  sort: "high",
  qualities: ["rare", "epic"],
  minGold: 1.5,
  maxGold: 20,
  minQuantity: 10,
  minListings: 5,
  category: "gear",
  slot: "head",
  itemType: "Plate",
  minLevel: 10,
  maxLevel: 20,
  classId: "mage",
  bis: "any",
  bisLevel: 20,
};
const GEAR_LINK = "cat=gear&slot=head&type=Plate&lvl=10-20&class=mage&bis=any&bisLvl=20";
const PHONE_LESS = "csort=market&cdir=asc&prof=tailoring&recipe=1";
const NO_BIS = { level: 0, label: "" };
const chipsOf = (filters: AuctionFilters) => auctionFilterChips(describeActiveFilters(phoneAuctionFilters(filters), "Mage", null, NO_BIS));

describe("the filters the phone's auction house has", () => {
  it("keeps the search, order, quality, price, units on sale, auctions, category, gear and top-pick filters", () => {
    expect(phoneAuctionFilters(SUPPORTED)).toEqual(SUPPORTED);
  });

  it("drops only the column sort a link asks for", () => {
    const link = filtersFromParams(new URLSearchParams(`${GEAR_LINK}&${PHONE_LESS}&q=linen&quality=rare`));
    expect(link.colSort).toBe("market");
    expect(phoneAuctionFilters(link)).toEqual({ ...link, colSort: null, colDir: NO_AUCTION_FILTERS.colDir });
  });

  it("makes one chip for each filter that is on, in the sheet's order, however many a link carries", () => {
    const chips = chipsOf(filtersFromParams(new URLSearchParams(`${GEAR_LINK}&${PHONE_LESS}&quality=rare,epic&min=1&max=2&qty=10&listings=5`)));
    expect(chips.map((chip) => chip.kind)).toEqual(["quality", "price", "quantity", "listings", "category", "slot", "type", "level", "usable", "bis"]);
  });

  it("makes no chip for the column sort of a link", () => {
    expect(chipsOf(filtersFromParams(new URLSearchParams(PHONE_LESS)))).toEqual([]);
  });

  it("reads a backwards price range low to high in the chip", () => {
    expect(chipsOf({ ...NO_AUCTION_FILTERS, minGold: 100, maxGold: 2 })[0].label).toBe("Price: 2g to 100g");
  });

  it("removes each chip's filter and no other", () => {
    let left = SUPPORTED;
    for (const chip of chipsOf(SUPPORTED)) left = { ...left, ...withoutAuctionFilter(chip) };
    expect(left).toEqual({ ...NO_AUCTION_FILTERS, query: "linen", sort: "high" });
  });
});

describe("what the list shows", () => {
  const ready = { prices: LOAD_STATUS.ready, hasPrices: true, needsIcons: false, icons: "loading", hasDataFailure: false, isDataPending: false } as const;

  it.each([
    ["prices still loading", { ...ready, prices: LOAD_STATUS.loading }, "loading"],
    ["prices failed", { ...ready, prices: LOAD_STATUS.error }, "pricesError"],
    ["a house with no prices", { ...ready, hasPrices: false }, "noPrices"],
    ["no need of the icon map, which is still loading", ready, "ready"],
    ["the quality filter, icon map loading", { ...ready, needsIcons: true }, "loading"],
    ["the quality filter, icon map failed", { ...ready, needsIcons: true, icons: "error" }, "qualitiesError"],
    ["the quality filter, icon map in", { ...ready, needsIcons: true, icons: "ready" }, "ready"],
    ["a gear filter whose item list is still loading", { ...ready, isDataPending: true }, "loading"],
    ["a gear filter whose item list failed", { ...ready, isDataPending: true, hasDataFailure: true }, "dataError"],
    ["a gear filter whose list failed on a house with no prices", { ...ready, hasPrices: false, hasDataFailure: true }, "noPrices"],
  ] as const)("%s", (_name, input, status) => {
    expect(auctionListStatus(input)).toBe(status);
  });
});

describe("an item's figures", () => {
  it("are said in words, with a cheapest of 0 unknown", () => {
    const figures = auctionFigures({ itemId: 1, name: "X", marketValue: 12005, minBuyout: 0, quantity: 23980, listings: 1 });
    expect(figures.marketValue).toEqual({ text: "1g 20s 5c", spoken: "1 gold 20 silver 5 copper" });
    expect(figures.cheapest).toEqual({ text: "—", spoken: "unknown" });
    expect(figures.onSale.text).toBe("23,980 on sale in 1 auction");
  });
});

describe("a number draft", () => {
  it.each(["12.5", "12,5", "0.0001", ".5", "5.", "100"])("takes %s with four decimals up to 100", (text) => {
    expect(parseNumberDraft(text, 0, 100, 4)).toMatchObject({ kind: "valid" });
  });

  it.each(["0.00001", "100.0001", "-1", "1.2.3", "x", "1e3"])("refuses %s", (text) => {
    expect(parseNumberDraft(text, 0, 100, 4)).toMatchObject({ kind: "invalid" });
  });

  it("says why it refused: out of range, not a number, or a thousands comma", () => {
    expect(parseNumberDraft("100.0001", 0, 100, 4)).toEqual({ kind: "invalid", reason: "range" });
    expect(parseNumberDraft("x", 0, 100, 4)).toEqual({ kind: "invalid", reason: "shape" });
    expect(parseNumberDraft("1,000", 0, 99999, 4)).toEqual({ kind: "invalid", reason: "grouping" });
  });

  it.each([".", ","])("treats a lone %s as an entry not yet finished, not an error", (text) => {
    expect(parseNumberDraft(text, 0, 100, 4)).toEqual({ kind: "unfinished" });
  });

  it("reads a comma as the point, and an empty box as empty", () => {
    expect(parseNumberDraft("12,5", 0, 100, 4)).toEqual({ kind: "valid", value: 12.5 });
    expect(parseNumberDraft("  ", 0, 100, 4)).toEqual({ kind: "empty" });
  });

  it("takes whole numbers only without decimals", () => {
    expect(parseNumberDraft("4.5", 1, 60)).toMatchObject({ kind: "invalid" });
    expect(parseNumberDraft("42", 1, 60)).toEqual({ kind: "valid", value: 42 });
  });
});

describe("the minimum choice chips", () => {
  it("picks Any when none is set, else the number", () => {
    expect(pickedChoice(null)).toBe("any");
    expect(pickedChoice(10)).toBe("10");
  });

  it("sets a minimum, and Any or the chip already picked clears it", () => {
    expect(choiceMinimum("100", null)).toBe(100);
    expect(choiceMinimum("100", 10)).toBe(100);
    expect(choiceMinimum("100", 100)).toBeNull();
    expect(choiceMinimum("any", 100)).toBeNull();
  });
});

describe("a number typed with a thousands comma", () => {
  it("is refused, while a comma point still reads as the point", () => {
    expect(parseNumberDraft("1,000", 0, 99999, 4)).toEqual({ kind: "invalid", reason: "grouping" });
    expect(parseNumberDraft("1,5", 0, 99999, 4)).toEqual({ kind: "valid", value: 1.5 });
  });
});

describe("a loading bar for a line of text", () => {
  it("is as tall as the line at the system text scale", () => {
    expect(scaledTextHeight(16, 1)).toBe(16);
    expect(scaledTextHeight(16, 1.3)).toBe(21);
    expect(scaledTextHeight(14, 2)).toBe(28);
  });
});
