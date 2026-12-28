import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import PropertyDetailSkeleton from "../src/features/properties/PropertyDetailSkeleton";
import FactSkeleton from "../src/features/shell/FactSkeleton";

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

  it("is built from invisible text, so the phone's own line height and text scale decide its height", async () => {
    setFontScale(2);
    await render(<FactSkeleton />);

    expect(StyleSheet.flatten(screen.getByTestId("fact-skeleton-value-sizer", { hidden: true }).props.style).opacity).toBe(0);
  });

  it("stands in for each fact on a detail page", async () => {
    await render(<PropertyDetailSkeleton />);

    expect(sizerFontSizes()).toEqual([14, 16]);
  });

  it("sizes a detail page's title bar from the title's own font size and weight", async () => {
    await render(<PropertyDetailSkeleton />);

    const title = screen.getAllByText(" ", { hidden: true })[0];
    expect(StyleSheet.flatten(title.props.style)).toMatchObject({ fontSize: 24, fontWeight: "600" });
  });
});
