import { fireEvent, render, screen } from "@testing-library/react-native";
import SheetHeader from "../components/SheetHeader";

describe("SheetHeader", () => {
  it("shows the title as a header and the actions in the order given", async () => {
    await render(<SheetHeader actions={[{ label: "Clear", onPress: jest.fn() }, { label: "Done", onPress: jest.fn() }]} title="Filters" />);
    expect(screen.getByRole("header", { name: "Filters" })).toBeTruthy();
    const labels = screen.getAllByText(/^(Clear|Done)$/).map((text) => text.props.children);
    expect(labels).toEqual(["Clear", "Done"]);
  });

  it("runs the pressed action", async () => {
    const onClear = jest.fn();
    const onDone = jest.fn();
    await render(<SheetHeader actions={[{ label: "Clear", onPress: onClear }, { label: "Done", onPress: onDone }]} title="Filters" />);
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onClear).not.toHaveBeenCalled();
  });

  it("names an action by its accessibilityLabel when given one", async () => {
    await render(<SheetHeader actions={[{ label: "Done", accessibilityLabel: "Close the map", onPress: jest.fn() }]} title="Mirage" />);
    expect(screen.getByRole("button", { name: "Close the map" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
  });
});
