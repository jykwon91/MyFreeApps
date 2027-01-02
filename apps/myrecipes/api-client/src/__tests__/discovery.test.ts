import { describe, expect, it } from "vitest";
import { CONNECTION_MESSAGES } from "../constants/connectionCopy";
import { DAILY_LIMIT_ERROR_CODE, DAILY_LIMIT_MESSAGE } from "../constants/dailyLimit";
import type { DiscoveredDetail } from "../types/recipe/discovery";
import { discoveredRecipeDraft } from "../utils/discoveredRecipeDraft";
import { discoveryReadErrorMessage } from "../utils/discoveryReadErrorMessage";
import { discoverySearchErrorMessage } from "../utils/discoverySearchErrorMessage";
import { formatMinutes } from "../utils/formatMinutes";
import { formatTotalMinutes } from "../utils/formatTotalMinutes";
import { hostLabel } from "../utils/hostLabel";

const DAILY_LIMIT_ERROR = { status: 429, data: { detail: { code: DAILY_LIMIT_ERROR_CODE, message: "spent" } } };

const DETAIL: DiscoveredDetail = {
  title: "Flan",
  source_type: "website",
  site_name: "Serious Eats",
  url: "https://www.seriouseats.com/flan",
  image_url: null,
  summary: "",
  draft: {
    title: "Flan",
    description: null,
    source: "Serious Eats",
    servings: null,
    prep_minutes: null,
    cook_minutes: null,
    ingredients: [],
    steps: [],
  },
  tips: [],
  community_notes: [],
  sources: [],
};

describe("formatMinutes", () => {
  it("reads as a cook says it, and keeps zero", () => {
    expect(formatMinutes(0)).toBe("0 min");
    expect(formatMinutes(59)).toBe("59 min");
    expect(formatMinutes(60)).toBe("1 hr");
    expect(formatMinutes(90)).toBe("1 hr 30 min");
    expect(formatMinutes(125)).toBe("2 hr 5 min");
  });
});

describe("formatTotalMinutes", () => {
  it("reads as a cook says it, and is empty for no time", () => {
    expect(formatTotalMinutes(45)).toBe("45 min");
    expect(formatTotalMinutes(60)).toBe("1 hr");
    expect(formatTotalMinutes(90)).toBe("1 hr 30 min");
    expect(formatTotalMinutes(0)).toBeNull();
    expect(formatTotalMinutes(null)).toBeNull();
  });
});

describe("hostLabel", () => {
  it("names the site without www, port, path or credentials", () => {
    expect(hostLabel("https://www.SeriousEats.com/flan?x=1")).toBe("seriouseats.com");
    expect(hostLabel("http://user:pw@blog.example:8080/a")).toBe("blog.example");
    expect(hostLabel("https://reddit.com")).toBe("reddit.com");
  });

  it("is empty for something that isn't a URL", () => {
    expect(hostLabel("not a url")).toBe("");
    expect(hostLabel("")).toBe("");
  });
});

describe("discoveredRecipeDraft", () => {
  it("credits the publisher and the page when the draft named a source", () => {
    expect(discoveredRecipeDraft(DETAIL).source).toBe("Serious Eats (https://www.seriouseats.com/flan)");
    expect(discoveredRecipeDraft({ ...DETAIL, site_name: null }).source).toBe(DETAIL.url);
  });

  it("records the page when the draft named none", () => {
    expect(discoveredRecipeDraft({ ...DETAIL, draft: { ...DETAIL.draft, source: null } }).source).toBe(DETAIL.url);
  });
});

describe("discovery error messages", () => {
  it("says why a search failed, by status", () => {
    expect(discoverySearchErrorMessage({ status: 422 })).toMatch(/couldn't find recipes/);
    expect(discoverySearchErrorMessage({ status: 429 })).toMatch(/a lot of searches/);
    expect(discoverySearchErrorMessage(DAILY_LIMIT_ERROR)).toBe(DAILY_LIMIT_MESSAGE);
    expect(discoverySearchErrorMessage({ status: 503 })).toMatch(/isn't available/);
    expect(discoverySearchErrorMessage({ status: 500 })).toMatch(/Something went wrong/);
    expect(discoverySearchErrorMessage(null)).toMatch(/Something went wrong/);
  });

  it("says why a read failed, by status", () => {
    expect(discoveryReadErrorMessage({ status: 422 })).toMatch(/Open the original/);
    expect(discoveryReadErrorMessage({ status: 400 })).toMatch(/can't be opened/);
    expect(discoveryReadErrorMessage({ status: 429 })).toMatch(/a lot of recipes/);
    expect(discoveryReadErrorMessage(DAILY_LIMIT_ERROR)).toBe(DAILY_LIMIT_MESSAGE);
    expect(discoveryReadErrorMessage({ status: 500 })).toMatch(/try another result/);
  });

  it("blames the connection, not the page or the search, when no answer came back", () => {
    for (const error of [{ status: undefined, data: "Network Error" }, { status: "FETCH_ERROR" }, { status: "TIMEOUT_ERROR" }]) {
      expect(discoverySearchErrorMessage(error)).toBe(CONNECTION_MESSAGES.discoverySearch);
      expect(discoveryReadErrorMessage(error)).toBe(CONNECTION_MESSAGES.discoveryRead);
    }
    expect(discoveryReadErrorMessage(undefined)).toMatch(/try another result/);
  });
});
