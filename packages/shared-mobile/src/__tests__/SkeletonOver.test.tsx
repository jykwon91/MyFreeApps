import { render, screen } from "@testing-library/react-native";
import { StyleSheet, Text } from "react-native";
import FormField from "../components/FormField";
import InputSizer from "../components/InputSizer";
import SkeletonOver from "../components/SkeletonOver";

describe("SkeletonOver", () => {
  it("hides its invisible content from a screen reader and from touches, and draws it with no opacity", async () => {
    await render(
      <SkeletonOver testID="over">
        <Text>sizing text</Text>
      </SkeletonOver>,
    );

    const content = screen.getByTestId("over-sizer", { hidden: true });
    expect(content.props.accessibilityElementsHidden).toBe(true);
    expect(content.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(content.props.pointerEvents).toBe("none");
    expect(StyleSheet.flatten(content.props.style).opacity).toBe(0);
  });

  it("draws its bar filling the invisible content, so the content's size is the bar's", async () => {
    await render(
      <SkeletonOver testID="over">
        <Text>sizing text</Text>
      </SkeletonOver>,
    );

    expect(StyleSheet.flatten(screen.getByTestId("over", { hidden: true }).props.style)).toMatchObject({ ...StyleSheet.flatten(StyleSheet.absoluteFill), height: "100%", width: "100%" });
  });
});

describe("InputSizer", () => {
  it("lays out its text box in the style FormField draws its own, so the skeleton's bar is the field's height", async () => {
    await render(
      <>
        <FormField label="Name" onChangeText={() => undefined} value="" />
        <InputSizer />
      </>,
    );
    const [field, sizer] = screen.getAllByDisplayValue("").map((input) => StyleSheet.flatten(input.props.style));

    expect(sizer).toEqual(field);
  });
});
