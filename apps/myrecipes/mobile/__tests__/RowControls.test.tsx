import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import RowControls from "../src/features/recipeForm/RowControls";

describe("RowControls", () => {
  it("wraps its buttons so large text cannot push them off the left edge", async () => {
    await render(<RowControls name="step 1" isFirst={false} isLast={false} disabled={false} onMove={() => {}} onRemove={() => {}} />);

    expect(StyleSheet.flatten(screen.getByTestId("row-controls").props.style).flexWrap).toBe("wrap");
    expect(screen.getByLabelText("Move step 1 up")).toBeTruthy();
  });
});
