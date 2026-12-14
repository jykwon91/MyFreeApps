/** What the types can't stop (JSON.parse, Object.assign, spread of an `object`, a generic cast, mutation) is caught when a tag is shown. */
import { describe, expect, it } from "vitest";
import {
  checkedProvenanceTag,
  isNoSourceEvidence,
  legendTag,
  NO_SOURCE_LOOT_TAG,
  NO_SOURCE_TRAINERS_TAG,
  NO_SOURCE_VENDOR_TAG,
  withNote,
} from "../wow/data/provenance/noSourceTags";
import { PROVENANCE, type Provenance } from "../wow/types/provenance/provenance";
import type { ProvenanceTag } from "../wow/types/provenance/provenanceTag";

function cast<T>(value: unknown): T {
  return value as T;
}

const SHARED = [NO_SOURCE_LOOT_TAG, NO_SOURCE_VENDOR_TAG, NO_SOURCE_TRAINERS_TAG];

describe("a No Forever source tag is only shown with evidence this module wrote", () => {
  const MADE_UP = { provenance: "noSource", detail: "made up" };
  const extra: object = { detail: "made up" };

  it.each([
    ["B1 JSON.parse", () => JSON.parse(JSON.stringify(MADE_UP)) as ProvenanceTag],
    ["B2 Object.assign", () => Object.assign({}, NO_SOURCE_LOOT_TAG, { detail: "made up" }) as ProvenanceTag],
    ["B3 spread of an object-typed value", () => ({ ...NO_SOURCE_LOOT_TAG, ...extra }) as ProvenanceTag],
    ["B7 a generic cast helper", () => cast<ProvenanceTag>(MADE_UP)],
    ["a tag with no detail at all", () => cast<ProvenanceTag>({ provenance: "noSource" })],
  ])("%s is shown as Unconfirmed, with the reason", (_form, make) => {
    const shown = checkedProvenanceTag(make());
    expect(shown.provenance).toBe(PROVENANCE.unconfirmed);
    expect(shown.detail).toContain("check behind that tag is missing");
  });

  it("shows the shared tags, and a note put in front of one, as they are", () => {
    for (const tag of [...SHARED, withNote(NO_SOURCE_LOOT_TAG, "A note.")]) {
      expect(checkedProvenanceTag(tag)).toBe(tag);
      expect(isNoSourceEvidence(tag.detail)).toBe(true);
    }
  });

  it("leaves every other kind alone, even with a detail it never wrote", () => {
    const tag: ProvenanceTag = { provenance: PROVENANCE.classic, detail: "anything" };
    expect(checkedProvenanceTag(tag)).toBe(tag);
  });

  it("B9: the shared tags are frozen, so an alias can't rewrite their evidence", () => {
    for (const tag of SHARED) {
      expect(Object.isFrozen(tag)).toBe(true);
      const alias: { detail: string } = tag;
      expect(() => {
        alias.detail = "made up";
      }).toThrow(TypeError);
    }
  });

  it("the legend lists every kind, and its No Forever source entry is a shared, checked tag", () => {
    const kinds = Object.values(PROVENANCE) as Provenance[];
    for (const kind of kinds) {
      const tag = legendTag(kind);
      expect(tag.provenance).toBe(kind);
      expect(checkedProvenanceTag(tag)).toBe(tag);
    }
  });
});
