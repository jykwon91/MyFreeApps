describe("the test locale", () => {
  it("is English (US), whatever the machine is set to (in a jest run of several files), so dates and numbers read the same everywhere", () => {
    expect(new Intl.DateTimeFormat().resolvedOptions().locale).toBe("en-US");
    expect(new Date(2026, 10, 1).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })).toBe("Nov 1, 2026");
    expect((1234.5).toLocaleString()).toBe("1,234.5");
  });
});
