import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import TextLineSkeleton from "../components/TextLineSkeleton";
import { SKELETON_BLANK_LINE } from "../constants/skeleton";

const sizer = () => StyleSheet.flatten(screen.getByTestId("line-sizer", { hidden: true }).props.style);

describe("TextLineSkeleton", () => {
  it("is sized by an invisible line of text at the font size and weight it stands in for", async () => {
    await render(<TextLineSkeleton fontSize={24} fontWeight="600" testID="line" />);

    expect(sizer()).toMatchObject({ fontSize: 24, fontWeight: "600", opacity: 0 });
    expect(screen.getByTestId("line-sizer", { hidden: true }).props.children).toBe(SKELETON_BLANK_LINE);
  });

  it("lays out the words it stands in for when it is a paragraph, so the bar covers as many lines as they wrap to", async () => {
    await render(<TextLineSkeleton fontSize={12} testID="line" text="Optional. For example: used for short-term furnished rentals." />);

    expect(screen.getByTestId("line-sizer", { hidden: true }).props.children).toBe("Optional. For example: used for short-term furnished rentals.");
  });

  it("hides the invisible text from a screen reader", async () => {
    await render(<TextLineSkeleton fontSize={12} testID="line" />);

    expect(screen.getByTestId("line-sizer", { hidden: true }).props.accessibilityElementsHidden).toBe(true);
  });
});
