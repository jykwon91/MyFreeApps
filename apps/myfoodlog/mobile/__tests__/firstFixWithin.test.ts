import { firstFixWithin } from "../src/utils/firstFixWithin";

describe("firstFixWithin", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("gives the answer when it comes in time", async () => {
    await expect(firstFixWithin(() => Promise.resolve("here"), 10_000)).resolves.toBe("here");
  });

  it("gives null when the lookup never answers", async () => {
    const result = firstFixWithin(() => new Promise<string>(() => undefined), 10_000);
    await jest.advanceTimersByTimeAsync(10_000);
    await expect(result).resolves.toBeNull();
  });

  it("passes a failure on, and leaves no timer behind", async () => {
    await expect(firstFixWithin(() => Promise.reject(new Error("off")), 10_000)).rejects.toThrow("off");
    expect(jest.getTimerCount()).toBe(0);
  });
});
