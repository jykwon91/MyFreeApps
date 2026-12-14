import { NO_SOURCE_LOOT_TAG } from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import { PROVENANCE_LABEL } from "@mygamingassistant/api-client/wow/data/provenance/provenanceLabels";
import type { DownrankFormulaPoint } from "@mygamingassistant/api-client/wow/types/downrank/downrankFormulaPoint";
import type { ProvenanceTag } from "@mygamingassistant/api-client/wow/types/provenance/provenanceTag";
import { render, screen } from "@testing-library/react-native";
import DownrankFormulaPointItem from "../src/features/wow/downrank/DownrankFormulaPointItem";
import ProvenanceChip from "../src/features/wow/shared/ProvenanceChip";

const forged = JSON.parse('{"provenance":"noSource","detail":"made up"}') as ProvenanceTag;

describe("a provenance chip never says No Forever source without the checked tables behind it", () => {
  it("shows a shared tag as it is", async () => {
    await render(<ProvenanceChip tag={NO_SOURCE_LOOT_TAG} />);
    expect(screen.getByText(PROVENANCE_LABEL.noSource)).toBeTruthy();
  });

  it("shows a forged one as Unconfirmed", async () => {
    await render(<ProvenanceChip tag={forged} />);
    expect(screen.getByText(PROVENANCE_LABEL.unconfirmed)).toBeTruthy();
    expect(screen.queryByText(PROVENANCE_LABEL.noSource)).toBeNull();
  });

  it("the downrank rule sheet shows a forged tag and its detail as Unconfirmed too", async () => {
    const point: DownrankFormulaPoint = { key: "share", text: "A rule", tags: [forged] };
    await render(<DownrankFormulaPointItem point={point} />);
    expect(screen.getByText(PROVENANCE_LABEL.unconfirmed)).toBeTruthy();
    expect(screen.queryByText("made up")).toBeNull();
  });
});
