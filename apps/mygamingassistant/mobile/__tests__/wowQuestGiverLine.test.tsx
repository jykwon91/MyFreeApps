import type { QuestGiver } from "@mygamingassistant/api-client/wow/types/dungeons/questGiver";
import { QUEST_TARGET_KIND } from "@mygamingassistant/api-client/wow/types/dungeons/questTargetKind";
import { fireEvent, screen } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { View } from "react-native";
import { MAP_MESSAGES } from "../src/constants/wowMap";
import QuestGiverLine from "../src/features/wow/quests/QuestGiverLine";

// An NPC that stands in two zones: each line names one of its spots.
const MULTI_SPAWN_NPC = 5891;
const giverIn = (zoneId: number, zoneName: string): QuestGiver => ({
  kind: QUEST_TARGET_KIND.npc,
  id: MULTI_SPAWN_NPC,
  name: "Test Giver",
  side: null,
  insideDungeon: false,
  place: { zoneId, zoneName, subzone: "", x: 40, y: 50 },
});

function open(givers: readonly QuestGiver[]) {
  return renderRouter(
    {
      index: () => (
        <View>
          {givers.map((giver, index) => (
            <QuestGiverLine giver={giver} icons={null} key={index} />
          ))}
        </View>
      ),
      "wow-forever/map": () => null,
    },
    { initialUrl: "/" },
  );
}

describe("a quest giver's line", () => {
  // One NPC, two lines: each opens the zone its own line names.
  it.each([
    [1412, "Mulgore"],
    [1413, "The Barrens"],
  ])("opens the World Map on zone %i, the one the line names, for an NPC standing in more than one", async (zoneId, zoneName) => {
    await open([giverIn(zoneId, zoneName)]);
    await fireEvent.press(screen.getByRole("link", { name: MAP_MESSAGES.showOnMapLabel("Test Giver") }));
    expect(screen).toHavePathname("/wow-forever/map");
    expect(screen).toHaveSearchParams({ m: String(zoneId), npc: String(MULTI_SPAWN_NPC) });
  });

  it("has no map link for a giver inside a dungeon, an object or an item", async () => {
    await open([
      { ...giverIn(1412, "Mulgore"), insideDungeon: true },
      { ...giverIn(1412, "Mulgore"), kind: QUEST_TARGET_KIND.object },
      { ...giverIn(1412, "Mulgore"), kind: QUEST_TARGET_KIND.item, place: null },
    ]);
    expect(screen.getAllByText("Test Giver")).toHaveLength(3);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
