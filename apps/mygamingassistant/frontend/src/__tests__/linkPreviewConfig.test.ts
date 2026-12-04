import { describe, expect, it } from "vitest";
import { MGA_LINK_PREVIEW } from "@/constants/linkPreview";
import { GUILD_PAGE_PATH, GUILD_SLUG } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";

describe("link preview config", () => {
  it("shows the guild page's live backend-drawn card, not the generic WoW Forever one", () => {
    const route = MGA_LINK_PREVIEW.routes.find((r) => r.path === GUILD_PAGE_PATH);
    expect(route?.image).toBe(`/api/wow/guilds/${GUILD_SLUG}/preview.png`);
  });

  it("lists every route once and keeps the other WoW pages on the generic card", () => {
    const paths = MGA_LINK_PREVIEW.routes.map((r) => r.path);
    expect(new Set(paths).size).toBe(paths.length);
    const generic = MGA_LINK_PREVIEW.routes.filter((r) => r.path !== GUILD_PAGE_PATH);
    expect(generic.length).toBeGreaterThan(0);
    for (const route of generic) expect(route.image).toBe("/link-preview/wow-forever.png");
  });

  it("uses site-relative image paths, as the build plugin requires", () => {
    for (const page of [MGA_LINK_PREVIEW.root, ...MGA_LINK_PREVIEW.routes]) expect(page.image).toMatch(/^\/[^/\s]/);
  });
});

// vite.config.ts loads the config at build time. A package import there is left for Node to load, and the
// image build's Node can't read the package's TypeScript: every import it runs must be relative.
describe("link preview config's imports", () => {
  const FROM = "file:///app/frontend/src/__tests__/test.ts";
  const pathOf = (specifier: string, base: string) => new URL(specifier, base).pathname;
  const globbed = import.meta.glob<string>(["../constants/**/*.ts", "../../../api-client/src/**/*.ts"], {
    query: "?raw",
    import: "default",
    eager: true,
  });
  const sources = new Map(Object.entries(globbed).map(([key, source]) => [pathOf(key, FROM), source]));

  it("are all relative, all the way down", () => {
    const queue = [pathOf("../constants/linkPreview.ts", FROM)];
    const seen = new Set<string>();
    const packages: string[] = [];
    while (queue.length > 0) {
      const file = queue.pop()!;
      if (seen.has(file)) continue;
      seen.add(file);
      const source = sources.get(file);
      expect(source, file).toBeDefined();
      for (const [, specifier] of source!.matchAll(/^(?:import|export)\s+(?!type\b)(?:[^;"]*?\sfrom\s+)?"([^"]+)"/gm)) {
        if (specifier.startsWith(".")) queue.push(`${pathOf(specifier, `file://${file}`)}.ts`);
        else packages.push(`${file}: ${specifier}`);
      }
    }
    expect(seen.size).toBeGreaterThan(2);
    expect(packages).toEqual([]);
  });
});
