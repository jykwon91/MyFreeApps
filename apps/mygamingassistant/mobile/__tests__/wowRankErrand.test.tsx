import { FIRST_AID_RANKS } from "@mygamingassistant/api-client/wow/data/professions/crafting/firstAidTrainers";
import { render, screen } from "@testing-library/react-native";
import CraftRankRow from "../src/features/wow/professions/CraftRankRow";

const QUEST_RANK = FIRST_AID_RANKS.find((rank) => rank.trainers.kind === "quest");

describe("a rank taught by a quest", () => {
  it("names the NPC and where they stand before what the quest asks", async () => {
    if (QUEST_RANK?.trainers.kind !== "quest") throw new Error("First Aid has no quest rank");
    const t = QUEST_RANK.trainers;
    await render(<CraftRankRow faction="H" professionLabel="First Aid" rank={QUEST_RANK} zoneId={null} />);
    const npc = t.givers.H;
    expect(screen.getByText(`Do the quest ${t.quest}, from ${npc.name} (${npc.where}). ${t.detail.H}`, { exact: false })).toBeTruthy();
  });
});
