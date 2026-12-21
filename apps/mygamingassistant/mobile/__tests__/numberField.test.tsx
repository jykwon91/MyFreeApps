import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Keyboard } from "react-native";
import { useState } from "react";
import NumberField from "../src/components/NumberField";
import { NEGATIVE_NUMBER_KEYBOARD } from "../src/constants/numberField";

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
const enter = () => fireEvent(field(), "focus");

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

  it("hands over what its caller says an emptied field amounts to, and keeps the box empty meanwhile", async () => {
    function Bonus() {
      const [value, setValue] = useState<number | null>(30);
      return <NumberField emptiedAs={0} label="Level" max={60} min={0} onChange={(next) => { changed(next); setValue(next); }} value={value} />;
    }
    await render(<Bonus />);
    await type("");
    expect(changed.mock.calls).toEqual([[0]]);
    expect(screen.getByDisplayValue("")).toBeTruthy();
    await leave();
    expect(screen.getByDisplayValue("0")).toBeTruthy();
  });

  it("hands back the value it was entered with when emptied, for a field that always has one", async () => {
    function Required() {
      const [value, setValue] = useState<number | null>(60);
      return <NumberField emptiedAs="valueOnEntry" label="Level" max={60} min={1} onChange={(next) => { changed(next); setValue(next); }} value={value} />;
    }
    await render(<Required />);
    await enter();
    await type("6");
    await type("");
    expect(changed.mock.calls).toEqual([[6], [60]]);
    expect(screen.getByDisplayValue("")).toBeTruthy();
    await leave();
    expect(screen.getByDisplayValue("60")).toBeTruthy();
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

describe("a whole-number field whose text ends up refused", () => {
  const typeInTurn = async (...texts: string[]) => {
    for (const text of texts) await type(text);
  };

  it.each([
    ["no number", null],
    ["a number", 20],
  ])("doesn't leave a first digit applied when it started with %s", async (_what, start) => {
    await render(<Field start={start} />);
    await enter();
    await typeInTurn("6", "65");
    expect(changed).toHaveBeenLastCalledWith(start);
    expect(screen.getByDisplayValue("65")).toBeTruthy();
    expect(screen.getByText("Enter a whole number from 1 to 60.")).toBeTruthy();
    await leave();
    expect(screen.getByDisplayValue(start === null ? "" : String(start))).toBeTruthy();
  });

  it("goes back to what was in use when this visit to the field started, not an earlier one", async () => {
    await render(<Field start={null} />);
    await enter();
    await type("30");
    await leave();
    await enter();
    await typeInTurn("4", "400");
    expect(changed).toHaveBeenLastCalledWith(30);
  });

  it("applies the number again once the text is one it takes", async () => {
    await render(<Field start={20} />);
    await enter();
    await typeInTurn("6", "65", "6");
    expect(changed).toHaveBeenLastCalledWith(6);
    expect(screen.queryByText("Enter a whole number from 1 to 60.")).toBeNull();
  });
});

describe("a whole-number field whose caller is slow to apply what it's told", () => {
  const field_ = (value: number | null) => <NumberField label="Level" max={60} min={1} onChange={changed} value={value} />;
  const refusal = "Enter a whole number from 1 to 60.";

  it("takes the first digit back though it hasn't been applied yet", async () => {
    const { rerender } = await render(field_(null));
    await type("6");
    await type("65");
    expect(changed.mock.calls).toEqual([[6], [null]]);
    await rerender(field_(6));
    await rerender(field_(null));
    expect(screen.getByDisplayValue("65")).toBeTruthy();
    expect(screen.getByText(refusal)).toBeTruthy();
  });

  it("keeps the text while its own numbers come back one by one", async () => {
    const { rerender } = await render(field_(null));
    await type("6");
    await type("60");
    await rerender(field_(6));
    expect(screen.getByDisplayValue("60")).toBeTruthy();
    await rerender(field_(60));
    expect(screen.getByDisplayValue("60")).toBeTruthy();
  });

  it("shows a number it handed over on an earlier visit and the caller only now sets", async () => {
    const { rerender } = await render(field_(null));
    await enter();
    await type("6");
    await leave();
    await rerender(field_(6));
    expect(screen.getByDisplayValue("6")).toBeTruthy();
  });
});

describe("a whole-number field that hands over when it is left, with a slow caller", () => {
  const slow = (value: number | null) => <NumberField commitOn="end" label="Level" max={60} min={1} onChange={changed} value={value} />;

  it("hands over a number again after an emptied field it handed over as null, before the caller has applied that", async () => {
    await render(slow(60));
    await type("");
    await leave();
    await type("60");
    await leave();
    expect(changed.mock.calls).toEqual([[null], [60]]);
  });

  it("hands over nothing on going away for a number it has already handed over and the caller hasn't applied", async () => {
    const { unmount } = await render(slow(20));
    await type("33");
    await leave();
    await unmount();
    expect(changed.mock.calls).toEqual([[33]]);
  });
});

describe("a whole-number field that hands over when it is left", () => {
  function Late({ start = 60, emptiedAs = null }: { start?: number | null; emptiedAs?: number | null | "valueOnEntry" }) {
    const [value, setValue] = useState(start);
    return (
      <NumberField
        commitOn="end"
        emptiedAs={emptiedAs}
        invalidMessage="Type a level from 1 to 60"
        label="Level"
        max={60}
        min={1}
        onChange={(next) => {
          changed(next);
          setValue(next);
        }}
        value={value}
      />
    );
  }

  it("hands over nothing while it is typed in, and the number once it is left", async () => {
    await render(<Late start={20} />);
    await type("4");
    await type("42");
    expect(changed).not.toHaveBeenCalled();
    await leave();
    expect(changed.mock.calls).toEqual([[42]]);
    expect(screen.getByDisplayValue("42")).toBeTruthy();
  });

  it("hands over nothing for a first digit on the way to the number already in use", async () => {
    await render(<Late />);
    await enter();
    await type("6");
    await type("60");
    await leave();
    expect(changed).not.toHaveBeenCalled();
  });

  it("hands over on the keyboard's submit key, and not again when it is then left", async () => {
    await render(<Late start={20} />);
    await type("33");
    await fireEvent(field(), "submitEditing");
    await leave();
    expect(changed.mock.calls).toEqual([[33]]);
  });

  it("hands over when the keyboard is put away without leaving the field (the Android back key)", async () => {
    let hidden: () => void = () => {};
    const listen = jest.spyOn(Keyboard, "addListener").mockImplementation((event, callback) => {
      if (event === "keyboardDidHide") hidden = callback as () => void;
      return { remove: jest.fn() };
    });
    await render(<Late start={20} />);
    await type("33");
    expect(changed).not.toHaveBeenCalled();
    await act(async () => hidden());
    expect(changed.mock.calls).toEqual([[33]]);
    listen.mockRestore();
  });

  it("hands over an emptied field as what it amounts to", async () => {
    await render(<Late />);
    await type("");
    await leave();
    expect(changed.mock.calls).toEqual([[null]]);
    expect(screen.getByDisplayValue("")).toBeTruthy();
  });

  it("puts the number back when an emptied field amounts to nothing it can take", async () => {
    await render(<Late emptiedAs="valueOnEntry" />);
    await type("");
    await leave();
    expect(changed).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue("60")).toBeTruthy();
  });

  it("says its own words for text it refuses, and hands that over never", async () => {
    await render(<Late />);
    await type("61");
    expect(screen.getByText("Type a level from 1 to 60")).toBeTruthy();
    await leave();
    expect(changed).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue("60")).toBeTruthy();
  });

  it("hands over a number typed when the screen goes away, once", async () => {
    const { unmount } = await render(<Late start={20} />);
    await type("33");
    await unmount();
    expect(changed.mock.calls).toEqual([[33]]);
  });

  it("hands over nothing on going away if it already did, or if the text is refused", async () => {
    const first = await render(<Late start={20} />);
    await type("33");
    await leave();
    await first.unmount();
    expect(changed.mock.calls).toEqual([[33]]);
    changed.mockClear();
    const second = await render(<Late start={20} />);
    await type("99");
    await second.unmount();
    expect(changed).not.toHaveBeenCalled();
  });
});

describe("a number field with decimals", () => {
  function Gold() {
    const [value, setValue] = useState<number | null>(null);
    return <NumberField commitOn="end" decimals={4} label="Gold" max={100} min={0} onChange={(next) => { changed(next); setValue(next); }} value={value} />;
  }
  const gold = () => screen.getByLabelText(/^Gold/);

  it("uses a decimal pad, hands over a number with decimals when it is left, and says the places it takes for text it refuses", async () => {
    await render(<Gold />);
    expect(gold().props.keyboardType).toBe("decimal-pad");
    await fireEvent.changeText(gold(), "12.5");
    expect(changed).not.toHaveBeenCalled();
    await fireEvent(gold(), "blur");
    expect(changed.mock.calls).toEqual([[12.5]]);
    await fireEvent.changeText(gold(), "1.23456");
    expect(screen.getByText("Enter a number from 0 to 100, with up to 4 decimal places.")).toBeTruthy();
    await fireEvent(gold(), "blur");
    expect(changed.mock.calls).toEqual([[12.5]]);
    expect(screen.getByDisplayValue("12.5")).toBeTruthy();
  });

  it("shows no error for a lone point on the way to a number, and applies nothing", async () => {
    await render(<Gold />);
    await fireEvent.changeText(gold(), ".");
    expect(screen.queryByText(/Enter a number/)).toBeNull();
    await fireEvent(gold(), "blur");
    expect(changed).not.toHaveBeenCalled();
  });

  it("tells a thousands comma to be left out", async () => {
    await render(<Gold />);
    await fireEvent.changeText(gold(), "1,000");
    expect(screen.getByText("Leave out the comma (1000).")).toBeTruthy();
    await fireEvent(gold(), "blur");
    expect(changed).not.toHaveBeenCalled();
  });
});

describe("a field whose range starts below zero", () => {
  function Stat({ start }: { start: number | null }) {
    const [value, setValue] = useState(start);
    return <NumberField decimals={1} label="Amount" max={999} min={-999} onChange={(next) => { changed(next); setValue(next); }} value={value} />;
  }
  const amount = () => screen.getByLabelText(/^Amount/);

  it("shows a negative value it is given without an error, on a keyboard that has a minus sign", async () => {
    await render(<Stat start={-5} />);
    expect(screen.getByDisplayValue("-5")).toBeTruthy();
    expect(screen.queryByText(/Enter a number/)).toBeNull();
    expect(amount().props.keyboardType).toBe(NEGATIVE_NUMBER_KEYBOARD);
  });

  it("hands over a negative number as it is typed, and a lone minus is not yet an entry", async () => {
    await render(<Stat start={3} />);
    await fireEvent.changeText(amount(), "-");
    expect(screen.queryByText(/Enter a number/)).toBeNull();
    expect(changed).not.toHaveBeenCalled();
    await fireEvent.changeText(amount(), "-2.5");
    expect(changed.mock.calls).toEqual([[-2.5]]);
  });

  it("takes a leading plus as a tooltip writes it, and a lone plus is not yet an entry", async () => {
    await render(<Stat start={3} />);
    await fireEvent.changeText(amount(), "+");
    expect(screen.queryByText(/Enter a number/)).toBeNull();
    expect(changed).not.toHaveBeenCalled();
    await fireEvent.changeText(amount(), "+20");
    expect(changed.mock.calls).toEqual([[20]]);
    expect(screen.queryByText(/Enter a number/)).toBeNull();
  });

  it("refuses a number below the range, and a minus in a range that has none", async () => {
    await render(<Stat start={3} />);
    await fireEvent.changeText(amount(), "-1000");
    expect(screen.getByText("Enter a number from -999 to 999, with up to 1 decimal places.")).toBeTruthy();
    await render(<Field start={20} />);
    await type("-3");
    expect(screen.getByText("Enter a whole number from 1 to 60.")).toBeTruthy();
  });
});
