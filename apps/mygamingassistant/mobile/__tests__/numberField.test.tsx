import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import NumberField from "../src/components/NumberField";

const changed = jest.fn();

function Field({ start, keepsEmpty = false }: { start: number | null; keepsEmpty?: boolean }) {
  const [value, setValue] = useState(start);
  return (
    <NumberField
      label="Level"
      max={60}
      min={1}
      onChange={(next) => {
        changed(next);
        if (next !== null || !keepsEmpty) setValue(next);
      }}
      value={value}
    />
  );
}

const field = () => screen.getByLabelText(/^Level/);
const type = (text: string) => fireEvent.changeText(field(), text);
const leave = () => fireEvent(field(), "blur");

beforeEach(() => changed.mockClear());

describe("a whole-number field", () => {
  it("hands over each number in range as it is typed, on a number pad", async () => {
    await render(<Field start={null} />);
    expect(field().props.keyboardType).toBe("number-pad");
    await type("4");
    await type("42");
    expect(changed.mock.calls).toEqual([[4], [42]]);
  });

  it.each(["0", "61", "4.5", "-3", "x"])("keeps %s on screen, says what it takes and changes nothing, until it's left", async (text) => {
    await render(<Field start={20} />);
    await type(text);
    expect(screen.getByDisplayValue(text)).toBeTruthy();
    expect(screen.getByText("Enter a whole number from 1 to 60.")).toBeTruthy();
    expect(changed).not.toHaveBeenCalled();
    await leave();
    expect(screen.getByDisplayValue("20")).toBeTruthy();
    expect(screen.queryByText("Enter a whole number from 1 to 60.")).toBeNull();
  });

  it("hands over nothing when emptied, and stays empty for a caller that takes that", async () => {
    await render(<Field start={20} />);
    await type("");
    expect(changed.mock.calls).toEqual([[null]]);
    await leave();
    expect(screen.getByDisplayValue("")).toBeTruthy();
  });

  it("puts the number back on leaving for a caller that needs one", async () => {
    await render(<Field keepsEmpty start={20} />);
    await type("");
    expect(screen.getByDisplayValue("")).toBeTruthy();
    await leave();
    expect(screen.getByDisplayValue("20")).toBeTruthy();
  });

  it("follows a value changed from outside", async () => {
    const { rerender } = await render(<NumberField label="Level" max={60} min={1} onChange={changed} value={12} />);
    await rerender(<NumberField label="Level" max={60} min={1} onChange={changed} value={null} />);
    expect(screen.getByDisplayValue("")).toBeTruthy();
    await rerender(<NumberField label="Level" max={60} min={1} onChange={changed} value={33} />);
    expect(screen.getByDisplayValue("33")).toBeTruthy();
  });
});

describe("a whole-number field holding text it doesn't take", () => {
  it("empties when the value is cleared from outside, though both amount to no number", async () => {
    const { rerender } = await render(<NumberField label="Level" max={60} min={1} onChange={changed} value={6} />);
    await type("65");
    await rerender(<NumberField label="Level" max={60} min={1} onChange={changed} value={null} />);
    expect(screen.getByDisplayValue("")).toBeTruthy();
    expect(screen.queryByText("Enter a whole number from 1 to 60.")).toBeNull();
  });
});
