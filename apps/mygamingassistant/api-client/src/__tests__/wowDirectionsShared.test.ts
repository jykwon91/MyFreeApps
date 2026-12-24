import { beforeAll, describe, expect, it } from "vitest";
import { DIRECTIONS_COPY } from "../wow/data/worldMap/directionsCopy";
import { ENDPOINT_SUBMIT, submitEndpointText, unknownEndpointMessage } from "../wow/worldMap/endpointSubmit";
import { flightPlaceName, groupFlightNodes } from "../wow/worldMap/flightPathGroups";
import { insideClimbText, insideSketchText } from "../wow/worldMap/insideSketchText";
import type { InsideRun } from "../wow/worldMap/insideRuns";
import { loadWorldMap } from "../wow/worldMap/loadWorldMap";
import { buildPlaces, type Place } from "../wow/worldMap/places";
import { searchMap } from "../wow/worldMap/search";
import { ENDPOINT_KIND } from "../wow/worldMap/trip";
import { FACTION, type FlightNode, type WorldMapData } from "../wow/types/worldMap";

const ELWYNN = 1429;
let data: WorldMapData;
let places: Place[];

beforeAll(async () => {
  data = await loadWorldMap();
  places = buildPlaces(data);
});

function submit(text: string, canShowAll = false) {
  const results = searchMap(text, data, places, { faction: FACTION.alliance, player: null });
  return submitEndpointText({ text, searched: results.didYouMean ?? text.trim(), data, places, currentZoneId: ELWYNN, results, canShowAll });
}

describe("submitEndpointText", () => {
  it("reads coordinates on the current zone as a point", () => {
    expect(submit("42.1, 65.9")).toEqual({ kind: ENDPOINT_SUBMIT.choose, end: { kind: ENDPOINT_KIND.point, zoneId: ELWYNN, x: 42.1, y: 65.9 } });
  });

  it("says what is wrong with numbers it cannot read", () => {
    const outcome = submit("123, 456");
    expect(outcome.kind).toBe(ENDPOINT_SUBMIT.error);
  });

  it("takes a place named exactly over the NPCs who live there", () => {
    const outcome = submit("Goldshire");
    expect(outcome.kind).toBe(ENDPOINT_SUBMIT.choose);
    if (outcome.kind === ENDPOINT_SUBMIT.choose) expect(outcome.end).toEqual({ kind: ENDPOINT_KIND.place, placeId: places.find((p) => p.name === "Goldshire")?.id });
  });

  it("takes an NPC's best match for a name", () => {
    const outcome = submit("Maximillian Crowe");
    expect(outcome.kind).toBe(ENDPOINT_SUBMIT.choose);
    if (outcome.kind === ENDPOINT_SUBMIT.choose) expect(outcome.end.kind).toBe(ENDPOINT_KIND.npc);
  });

  it("offers every match of a kind of NPC only where the box can show them", () => {
    expect(submit("warlock trainer", true)).toEqual({ kind: ENDPOINT_SUBMIT.showAll });
    expect(submit("warlock trainer", false).kind).toBe(ENDPOINT_SUBMIT.choose);
  });

  it("takes the corrected spelling of a misspelt place", () => {
    const outcome = submit("tirisfal glaeds");
    expect(outcome.kind).toBe(ENDPOINT_SUBMIT.choose);
  });

  it("says it does not know what matches nothing", () => {
    expect(submit("zzzqqq nothing")).toEqual({ kind: ENDPOINT_SUBMIT.error, message: unknownEndpointMessage("zzzqqq nothing") });
  });
});

function node(id: number, name: string, zone: number, continent: number): FlightNode {
  return { id, name, continent, zone, world: { continent, x: 0, y: 0 }, faction: "alliance", subzone: "", x: 0, y: 0 } as FlightNode;
}

describe("groupFlightNodes", () => {
  it("groups by continent then zone, each in name order, with every id of a continent", () => {
    const zoneA = [...data.zoneById.values()][0];
    const zoneB = [...data.zoneById.values()].find((z) => z.name !== zoneA.name) ?? zoneA;
    const nodes = [node(3, "Zed, Place", zoneB.id, 1), node(1, "Bee, Place", zoneA.id, 0), node(2, "Aye, Place", zoneA.id, 0)];
    const groups = groupFlightNodes(nodes, data);
    expect(groups.map((g) => g.continent)).toEqual([0, 1]);
    expect(groups[0].ids).toEqual([2, 1]);
    expect(groups[0].zones[0].nodes.map((n) => n.name)).toEqual(["Aye, Place", "Bee, Place"]);
  });

  it("files a flight master in an unknown zone under 'Other'", () => {
    const [group] = groupFlightNodes([node(9, "Lost, Nowhere", -1, -1)], data);
    expect(group.name).toBe(DIRECTIONS_COPY.otherZone);
    expect(group.zones[0].zoneName).toBe(DIRECTIONS_COPY.otherZone);
  });

  it("names a flight master by its place, without its zone", () => {
    expect(flightPlaceName(node(1, "Thelsamar, Loch Modan", 1, 0))).toBe("Thelsamar");
    expect(flightPlaceName(node(1, "Stormwind", 1, 0))).toBe("Stormwind");
  });
});

describe("insideSketchText", () => {
  const run = { name: "Defias Hideout", startsInside: false, endsInside: true, firstStep: 2, steps: [{}, {}, {}], yards: 123.4 } as unknown as InsideRun;

  it("says the way in, the destination and the numbering of the walk's full list", () => {
    expect(insideSketchText(run, "Edwin")).toEqual({
      title: "Inside Defias Hideout",
      startLabel: DIRECTIONS_COPY.insideStartWayIn,
      endLabel: "Edwin",
      first: 3,
      label: DIRECTIONS_COPY.insideSketchLabel("Defias Hideout", 3, 123),
    });
  });

  it("says you start inside and the way out when the stretch ends outside", () => {
    const text = insideSketchText({ ...run, name: "", startsInside: true, endsInside: false }, "Edwin");
    expect(text.startLabel).toBe(DIRECTIONS_COPY.insideStartYou);
    expect(text.endLabel).toBe(DIRECTIONS_COPY.insideEndWayOut);
    expect(text.title).toBe("Inside");
    expect(text.label).toContain("inside");
  });

  it("mentions a climb or a descent only when it is big enough to matter", () => {
    expect(insideClimbText(3)).toBe("");
    expect(insideClimbText(-7)).toBe("");
    expect(insideClimbText(12)).toMatch(/^, climbing /);
    expect(insideClimbText(-9)).toMatch(/^, going down /);
  });
});
