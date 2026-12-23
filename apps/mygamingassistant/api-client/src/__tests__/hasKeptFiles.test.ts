import { describe, expect, it } from "vitest";
import { hasKeptFiles } from "../wow/lib/advisor/hasKeptFiles";
import type { AdvisorUploads } from "../wow/types/advisor/advisorUploads";

describe("hasKeptFiles", () => {
  const bags = { character: "Test Character", savedAt: 1, items: {} };
  const reading = { readyAt: 1 };
  const log = (cooldowns: Record<string, Record<string, unknown>>) => ({ savedAt: 1, known: [], cooldowns }) as never;
  const kept = (over: Partial<AdvisorUploads>): AdvisorUploads => ({ bags: {}, log: null, ...over });

  it("is true for the character whose bags are kept, whatever the case of the name", () => {
    expect(hasKeptFiles(kept({ bags: { "test character": bags } }), "Test Character")).toBe(true);
  });

  it("is false for another character's bags", () => {
    expect(hasKeptFiles(kept({ bags: { "test character": bags } }), "Other Person")).toBe(false);
  });

  it("is true with this character's craft cooldowns, by full name or by first name, and false with another's", () => {
    expect(hasKeptFiles(kept({ log: log({ "test character": { 1: reading } }) }), "Test Character")).toBe(true);
    expect(hasKeptFiles(kept({ log: log({ test: { 1: reading } }) }), "Test Character")).toBe(true);
    expect(hasKeptFiles(kept({ log: log({ "other person": { 1: reading } }) }), "Test Character")).toBe(false);
  });

  it("is false with nothing kept, or with nobody selected", () => {
    expect(hasKeptFiles(kept({}), "Test Character")).toBe(false);
    expect(hasKeptFiles(kept({ bags: { "test character": bags } }), null)).toBe(false);
  });
});
