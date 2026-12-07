import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import ChipButton from "../components/ChipButton";

describe("ChipButton", () => {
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
});
