import { describe, expect, it } from "vitest";
import { describeClassifierCode } from "@/lib/review/describeClassifierCode";

describe("describeClassifierCode", () => {
  it("names the field and slug of an unresolved slug", () => {
    expect(describeClassifierCode("unresolved_slug:target_zone:a-short:game=cs2")).toBe(
      'The classifier answered target zone "a-short", which is not in the library, so that field is blank.',
    );
  });

  it("falls back to the raw field name for an unknown slug field", () => {
    expect(describeClassifierCode("unresolved_slug:agent:sova:game=?")).toContain('agent "sova"');
  });

  it("explains a game and a map hint override", () => {
    expect(describeClassifierCode("game_hint_override:claude=valorant:forced=cs2")).toBe(
      'The source pins the game to "cs2"; the classifier said "valorant".',
    );
    expect(describeClassifierCode("map_hint_override:claude=dust2:forced=mirage")).toBe(
      'The source pins the map to "mirage"; the classifier said "dust2".',
    );
  });

  it("explains an agent hint override", () => {
    expect(
      describeClassifierCode("agent_hint_override:claude=smoke:agent=omen:scoped=sova"),
    ).toBe(
      'The source is scoped to agent "sova"; the classifier said "smoke" (agent "omen"), so the utility is blank.',
    );
  });

  it("explains a cross-game map rejection", () => {
    expect(
      describeClassifierCode("cross_game_rejected:map=mirage:classified=valorant:actual=cs2"),
    ).toBe(
      'The classifier said game "valorant" but map "mirage" belongs to "cs2", so the map and zones are blank.',
    );
  });

  it("explains an invalid side and an invalid confidence", () => {
    expect(describeClassifierCode("invalid_side:left")).toContain('unknown side "left"');
    expect(describeClassifierCode("invalid_confidence:high")).toContain('("high")');
  });

  it("keeps a slug that contains a colon whole", () => {
    expect(describeClassifierCode("unresolved_slug:target_zone:a:b:game=cs2")).toContain('"a:b"');
  });

  it("does not claim the library lacks a slug when the game did not resolve", () => {
    const text = describeClassifierCode("unresolved_slug:map:mirage:game=?");
    expect(text).toContain("no game was identified");
    expect(text).not.toContain("not in the library");
  });

  it("returns the raw code when a part is missing, never undefined", () => {
    for (const code of [
      "game_hint_override:claude=cs2",
      "map_hint_override",
      "agent_hint_override:claude=smoke",
      "cross_game_rejected:map=mirage",
      "unresolved_slug:map",
      "invalid_side",
    ]) {
      expect(describeClassifierCode(code)).toBe(code);
    }
  });

  it("returns an unknown code unchanged", () => {
    expect(describeClassifierCode("something_new:x")).toBe("something_new:x");
  });
});
