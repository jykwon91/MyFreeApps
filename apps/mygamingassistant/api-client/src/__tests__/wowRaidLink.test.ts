import { describe, expect, it } from "vitest";
import { isRaidPlannerLink, raidLinkFromText, raidWebIdFromText } from "../wow/lib/raidLink";

const ID = "0123456789abcdef0123456789abcdef";
const DASHED = "01234567-89ab-cdef-0123-456789abcdef";

describe("raidWebIdFromText", () => {
  it.each([
    ["the bare id", ID],
    ["the bare id with spaces around it", `  ${ID}\n`],
    ["the bare id in capitals", ID.toUpperCase()],
    ["the id with dashes", DASHED],
    ["the page's link", `https://mga.example/wow-forever/raids/${ID}`],
    ["the link with the groups anchor", `https://mga.example/wow-forever/raids/${ID}#groups`],
    ["the link with a query", `https://mga.example/wow-forever/raids/${ID}?x=1`],
    ["the link with a trailing slash", `https://mga.example/wow-forever/raids/${ID}/`],
    ["the app's own scheme", `mygamingassistant://wow-forever/raids/${ID}`],
    ["the leader's planner link, taking the raid and not the key", `https://mga.example/wow-forever/raids/${ID}/plan#k=${"A".repeat(43)}`],
    ["a link inside a sentence", `Raid on Saturday: https://mga.example/wow-forever/raids/${ID} see you there`],
    ["a link followed by a line break", `https://mga.example/wow-forever/raids/${ID}\nSign up there`],
    ["a link in angle brackets, as Discord copies it", `<https://mga.example/wow-forever/raids/${ID}>`],
    ["a link in a Markdown link's brackets", `[the raid](https://mga.example/wow-forever/raids/${ID})`],
    ["a link with a dashed id", `https://mga.example/wow-forever/raids/${DASHED}`],
  ])("finds the raid in %s", (_name, text) => {
    expect(raidWebIdFromText(text)).toBe(ID);
  });

  it.each([
    ["nothing", ""],
    ["words", "next week's raid"],
    ["an id one character short", ID.slice(1)],
    ["an id one character long", `${ID}0`],
    ["an id with a letter outside hex", `${ID.slice(1)}g`],
    ["a link to another page", `https://mga.example/wow-forever/dungeons/${ID}`],
    ["a link whose id runs on", `https://mga.example/wow-forever/raids/${ID}0`],
    ["a link with no id", "https://mga.example/wow-forever/raids/"],
  ])("finds none in %s", (_name, text) => {
    expect(raidWebIdFromText(text)).toBeNull();
  });
});

describe("raidLinkFromText", () => {
  it("says a link to the groups anchor shows the groups", () => {
    expect(raidLinkFromText(`https://mga.example/wow-forever/raids/${ID}#groups`)).toEqual({ webId: ID, showGroups: true });
  });

  it.each([ID, `https://mga.example/wow-forever/raids/${ID}`, `https://mga.example/wow-forever/raids/${ID}#groupsx`])("does not for %s", (text) => {
    expect(raidLinkFromText(text)).toEqual({ webId: ID, showGroups: false });
  });

  it("is null for text with no raid", () => {
    expect(raidLinkFromText("hello")).toBeNull();
  });
});

describe("isRaidPlannerLink", () => {
  const KEY = "A".repeat(43);

  it("is true for the planner's link with its key", () => {
    expect(isRaidPlannerLink(`https://mga.example/wow-forever/raids/${ID}/plan#k=${KEY}`)).toBe(true);
  });

  it.each([`https://mga.example/wow-forever/raids/${ID}/plan`, `https://mga.example/wow-forever/raids/${ID}#groups`, ID, ""])("is false for %s", (text) => {
    expect(isRaidPlannerLink(text)).toBe(false);
  });
});
