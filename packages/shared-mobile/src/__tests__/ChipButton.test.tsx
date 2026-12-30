import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet, Text } from "react-native";
import ChipButton from "../components/ChipButton";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { DEFAULT_FONT_SCALE, setFontScale } from "../../test-support/fontScale";

function chipStyle(name: string) {
  return StyleSheet.flatten(screen.getByRole("button", { name }).props.style);
}

describe("ChipButton", () => {
  afterEach(() => setFontScale(DEFAULT_FONT_SCALE));

  it("is a plain button that presses", async () => {
    const onPress = jest.fn();
    await render(<ChipButton label="Add" onPress={onPress} />);

    await fireEvent.press(screen.getByRole("button", { name: "Add" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("is a checkbox that says whether it is on when given isChecked", async () => {
    await render(<ChipButton isChecked label="Remote" onPress={() => {}} />);

    expect(screen.getByRole("checkbox", { name: "Remote" }).props.accessibilityState).toMatchObject({ checked: true });
  });

  it("is a radio button, still saying whether it is on, when it is one of a single-choice group", async () => {
    await render(<ChipButton isChecked isSingleChoice label="Items" onPress={() => {}} />);

    expect(screen.getByRole("radio", { name: "Items" }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("reads its accessibility label instead of the visible label", async () => {
    await render(<ChipButton accessibilityLabel="Add Python" label="+ Python" onPress={() => {}} />);

    expect(screen.getByRole("button", { name: "Add Python" })).toBeTruthy();
  });

  it("draws a picture before the label, which a screen reader skips", async () => {
    await render(<ChipButton icon={<Text>picture</Text>} label="Mage" onPress={() => {}} />);

    expect(screen.getByRole("button", { name: "Mage" })).toBeTruthy();
    expect(screen.getByText("picture", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText("picture")).toBeNull();
  });

  it("does not press when disabled", async () => {
    const onPress = jest.fn();
    await render(<ChipButton disabled label="Add" onPress={onPress} />);

    await fireEvent.press(screen.getByRole("button", { name: "Add" }));
    expect(onPress).not.toHaveBeenCalled();
  });

  it("puts the picture beside the label at the default text size", async () => {
    setFontScale(DEFAULT_FONT_SCALE);
    await render(<ChipButton icon={<Text>picture</Text>} label="Blacksmithing" onPress={() => {}} />);

    expect(chipStyle("Blacksmithing")).toMatchObject({ flexDirection: "row", minHeight: MIN_TOUCH_TARGET });
  });

  it("puts the picture above the label at a large text size, so a long word has the chip's whole width and the chip stays a touch target tall", async () => {
    setFontScale(2);
    await render(<ChipButton icon={<Text>picture</Text>} label="Blacksmithing" onPress={() => {}} />);

    expect(chipStyle("Blacksmithing")).toMatchObject({ flexDirection: "column", minHeight: MIN_TOUCH_TARGET });
  });

  it("keeps a chip with no picture in one row at a large text size", async () => {
    setFontScale(2);
    await render(<ChipButton label="Blacksmithing" onPress={() => {}} />);

    expect(chipStyle("Blacksmithing")).toMatchObject({ flexDirection: "row" });
  });

  it("keeps a chip whose picture is null in one row at a large text size", async () => {
    setFontScale(2);
    await render(<ChipButton icon={null} label="Blacksmithing" onPress={() => {}} />);

    expect(chipStyle("Blacksmithing")).toMatchObject({ flexDirection: "row" });
  });
});
