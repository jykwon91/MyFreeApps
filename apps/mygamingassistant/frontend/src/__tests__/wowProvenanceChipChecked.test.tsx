import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import ProvenanceChip from "@/games/wow-forever/components/shared/ProvenanceChip";
import { NO_SOURCE_LOOT_TAG } from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import { PROVENANCE_LABEL } from "@mygamingassistant/api-client/wow/data/provenance/provenanceLabels";
import type { ProvenanceTag } from "@mygamingassistant/api-client/wow/types/provenance/provenanceTag";

describe("a provenance chip never says No Forever source without the checked tables behind it", () => {
  it("shows a shared tag as it is", () => {
    render(<ProvenanceChip tag={NO_SOURCE_LOOT_TAG} />);
    expect(screen.getByText(PROVENANCE_LABEL.noSource)).toBeInTheDocument();
  });

  it("shows a forged one as Unconfirmed", () => {
    const forged = JSON.parse('{"provenance":"noSource","detail":"made up"}') as ProvenanceTag;
    render(<ProvenanceChip tag={forged} />);
    expect(screen.getByText(PROVENANCE_LABEL.unconfirmed)).toBeInTheDocument();
    expect(screen.queryByText(PROVENANCE_LABEL.noSource)).not.toBeInTheDocument();
  });
});
