import { DUNGEON_MARKER_CLASS, MAP_LAYER_DEFS, QUEST_MARKER_CLASS, RAID_MARKER_CLASS, TRANSPORT_MARKER_CLASS } from "@mygamingassistant/api-client/wow/data/worldMap/layerCatalog";
import { SERVICE_MARKER_CLASS } from "@mygamingassistant/api-client/wow/data/worldMap/serviceKinds";
import { MAP_MARKER_COLORS } from "../src/constants/wowMapMarkerColors";

describe("the map's pin colours", () => {
  it("has a colour for every kind of marker the shared code draws, so none falls back to grey", () => {
    const classes = new Set([
      ...Object.values(SERVICE_MARKER_CLASS),
      ...MAP_LAYER_DEFS.map((def) => def.markerClass),
      QUEST_MARKER_CLASS,
      DUNGEON_MARKER_CLASS,
      RAID_MARKER_CLASS,
      TRANSPORT_MARKER_CLASS,
    ]);
    expect([...classes].filter((className) => !(className in MAP_MARKER_COLORS))).toEqual([]);
  });
});
