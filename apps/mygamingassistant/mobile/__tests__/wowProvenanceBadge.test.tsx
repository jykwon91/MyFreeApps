/** Long lists carry hundreds of source tags, so a tag brings nothing but itself until it's tapped. */
import { PROVENANCE_DESCRIPTION } from "@mygamingassistant/api-client/wow/data/provenance/provenanceLabels";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import ProvenanceBadge from "../src/features/wow/shared/ProvenanceBadge";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

describe("a source tag", () => {
  it("makes its sheet, which asks the phone about motion, only once tapped", async () => {
    const asked = jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled");
    await render(<ProvenanceBadge provenance="classic" />);
    expect(asked).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Classic data: what this means" }));
    expect(screen.getByText(PROVENANCE_DESCRIPTION.classic)).toBeTruthy();
    expect(asked).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText(PROVENANCE_DESCRIPTION.classic)).toBeNull();
  });
});
