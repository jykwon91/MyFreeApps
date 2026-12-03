import { describe, expect, it } from "vitest";
import PROMPT from "../../../backend/app/services/wow/chat/chat_tool_schema.py?raw";
import { ASK_SITE_PAGES } from "@/games/wow-forever/data/ask/askSitePages";
import { sitePagesMentioned } from "@/games/wow-forever/lib/ask/askFollowUps";

/** The prompt as Claude reads it: its backslash line continuations joined. */
const PROMPT_TEXT = PROMPT.replace(/\\\r?\n/g, "");

describe("pages Ask points to", () => {
  it.each(["Talents", "Best gear", "Playstyle builds", "Reputation rewards"])("the prompt names %s and a mention becomes its link", (title) => {
    expect(PROMPT_TEXT).toContain(title);
    const page = ASK_SITE_PAGES.find((p) => p.title === title)!;
    expect(sitePagesMentioned(`The site has a ${title} page.`)).toContainEqual(page);
  });
});
