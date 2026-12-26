import { spokenPrice } from "../src/features/investments/spokenPrice";

describe("spokenPrice", () => {
  it("says dollars and cents for a price to the cent, however the server pads it", () => {
    expect(spokenPrice("250.00000000", "USD")).toBe("250 dollars");
    expect(spokenPrice("250.10000000", "USD")).toBe("250 dollars and 10 cents");
    expect(spokenPrice("0.00000000", "USD")).toBe("0 dollars");
    expect(spokenPrice("1000000000.00000000", "USD")).toBe("1,000,000,000 dollars");
  });

  it("reads a sub-cent price digit for digit, so none is dropped", () => {
    expect(spokenPrice("10.12345000", "USD")).toBe("10.12345 dollars");
    expect(spokenPrice("0.00012000", "USD")).toBe("0.00012 dollars");
  });

  it("reads another currency as printed", () => {
    expect(spokenPrice("10.50000000", "EUR")).toBe("€10.50");
  });
});
