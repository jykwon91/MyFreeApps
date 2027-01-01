import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { FIRST_AID_RANKS } from "@mygamingassistant/api-client/wow/data/professions/crafting/firstAidTrainers";
import { fireEvent, screen } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { MAP_MESSAGES } from "../src/constants/wowMap";
import CraftRankRow from "../src/features/wow/professions/CraftRankRow";

const QUEST_RANK = FIRST_AID_RANKS.find((rank) => rank.trainers.kind === "quest");

function questRank() {
  if (QUEST_RANK?.trainers.kind !== "quest") throw new Error("First Aid has no quest rank");
  return { rank: QUEST_RANK, trainers: QUEST_RANK.trainers };
}

function open() {
  const { rank } = questRank();
  return renderRouter(
    { index: () => <CraftRankRow faction="H" professionLabel="First Aid" rank={rank} zoneId={null} />, "wow-forever/map": () => null },
    { initialUrl: "/" },
  );
}

describe("a rank taught by a quest", () => {
  it("names the NPC and where they stand before what the quest asks", async () => {
    const { trainers: t } = questRank();
    await open();
    const npc = t.givers.H;
    expect(screen.getByText(`Do the quest ${t.quest}, from ${npc.name} (${npc.where}). ${t.detail.H}`, { exact: false })).toBeTruthy();
  });

  it("opens the World Map on the NPC", async () => {
    const { trainers: t } = questRank();
    await open();
    await fireEvent.press(screen.getByRole("link", { name: MAP_MESSAGES.showOnMapLabel(t.givers.H.name) }));
    expect(screen).toHavePathname("/wow-forever/map");
    expect(screen).toHaveSearchParams({ npc: String(t.givers.H.npcId) });
  });

  it("also offers Directions to the NPC, which opens the World Map's directions as the website's link does", async () => {
    const { trainers: t } = questRank();
    await open();
    const npc = t.givers.H;
    await fireEvent.press(screen.getByRole("link", { name: DIRECTIONS_COPY.directionsTo(npc.name) }));
    expect(screen).toHavePathname("/wow-forever/map");
    expect(screen).toHaveSearchParams({ to: `npc:${npc.npcId}`, dir: "1" });
  });
});
