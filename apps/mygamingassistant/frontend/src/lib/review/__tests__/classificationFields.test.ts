import { describe, expect, it } from "vitest";
import type { Lineup } from "@mygamingassistant/api-client/types/game";
import {
  applySelectorValue,
  fieldsToAcceptBody,
  initFieldsFromLineup,
  missingRequiredFieldNames,
  selectorValueFromFields,
} from "../classificationFields";

function lineup(over: Partial<Lineup>): Lineup {
  return over as Lineup;
}

describe("initFieldsFromLineup", () => {
  it("prefers the classifier suggestion over the stored value", () => {
    const f = initFieldsFromLineup(
      lineup({ suggested_game_id: "sg", game_id: "g", suggested_side: "side_b", side: "side_a" }),
    );
    expect(f.game_id).toBe("sg");
    expect(f.side).toBe("side_b");
  });

  it("falls back to the stored value, then to an empty string", () => {
    const f = initFieldsFromLineup(lineup({ map_id: "m", title: "T" }));
    expect(f.map_id).toBe("m");
    expect(f.target_zone_id).toBe("");
    expect(f.notes).toBe("");
  });

  it("stringifies numeric anchors and setup seconds, keeping zero", () => {
    const f = initFieldsFromLineup(lineup({ aim_anchor_x: 0, aim_anchor_y: 0.25, setup_seconds: 3 }));
    expect(f.aim_anchor_x).toBe("0");
    expect(f.aim_anchor_y).toBe("0.25");
    expect(f.setup_seconds).toBe("3");
    expect(f.stand_anchor_x).toBe("");
  });
});

describe("fieldsToAcceptBody", () => {
  it("omits blank fields and unknown sides, and parses numbers", () => {
    const base = initFieldsFromLineup(lineup({}));
    expect(fieldsToAcceptBody({ ...base, side: "bogus" })).toEqual({});
    expect(
      fieldsToAcceptBody({
        ...base,
        side: "any",
        aim_anchor_x: "0.5",
        setup_seconds: "7",
        stand_anchor_y: "0",
      }),
    ).toEqual({ side: "any", aim_anchor_x: 0.5, setup_seconds: 7, stand_anchor_y: 0 });
  });
});

describe("selector mapping", () => {
  it("round-trips the five cascade ids and leaves the other fields alone", () => {
    const base = initFieldsFromLineup(lineup({ title: "Keep" }));
    const next = applySelectorValue(base, {
      gameId: "g",
      mapId: "m",
      standZoneId: "s",
      targetZoneId: "t",
      utilityTypeId: "u",
    });
    expect(next.title).toBe("Keep");
    expect(selectorValueFromFields(next)).toEqual({
      gameId: "g",
      mapId: "m",
      standZoneId: "s",
      targetZoneId: "t",
      utilityTypeId: "u",
    });
  });
});

describe("missingRequiredFieldNames", () => {
  it("lists the four required fields in hint order", () => {
    expect(missingRequiredFieldNames(initFieldsFromLineup(lineup({})))).toEqual([
      "target zone",
      "stand zone",
      "side",
      "utility type",
    ]);
  });

  it("is empty when all are set", () => {
    const f = initFieldsFromLineup(
      lineup({ target_zone_id: "t", stand_zone_id: "s", side: "any", utility_type_id: "u" }),
    );
    expect(missingRequiredFieldNames(f)).toEqual([]);
  });
});
