import { FactSkeleton, SKELETON_BLANK_LINE } from "@platform/mobile";
import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import PropertyDetailSkeleton from "../src/features/properties/PropertyDetailSkeleton";

function sizerFontSizes(): number[] {
  return screen
    .getAllByTestId(/^fact-skeleton-(label|value)-sizer$/, { hidden: true })
    .map((sizer) => Number(StyleSheet.flatten(sizer.props.style).fontSize));
}

describe("FactSkeleton", () => {
  it("lays out a line of the label's text size over a line of the value's, as the fact it stands in for does", async () => {
    await render(<FactSkeleton />);

    expect(sizerFontSizes()).toEqual([14, 16]);
  });

  it("draws each bar filling an invisible line of text, so the phone's own line height and text scale set its height", async () => {
    setFontScale(2);
    await render(<FactSkeleton />);

    for (const line of ["fact-skeleton-label", "fact-skeleton-value"]) {
      expect(StyleSheet.flatten(screen.getByTestId(`${line}-sizer`, { hidden: true }).props.style).opacity).toBe(0);
      expect(StyleSheet.flatten(screen.getByTestId(line, { hidden: true }).props.style)).toMatchObject({ ...StyleSheet.flatten(StyleSheet.absoluteFill), height: "100%" });
    }
  });

  it("stands in for each fact on a detail page", async () => {
    await render(<PropertyDetailSkeleton />);

    expect(sizerFontSizes()).toEqual([14, 16]);
  });

  it("sizes a detail page's title bar from the title's own font size and weight", async () => {
    await render(<PropertyDetailSkeleton />);

    const title = screen.getAllByText(SKELETON_BLANK_LINE, { hidden: true })[0];
    expect(StyleSheet.flatten(title.props.style)).toMatchObject({ fontSize: 24, fontWeight: "600" });
  });
});
