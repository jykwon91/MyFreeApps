import { useGuildRateLimitHold } from "@mygamingassistant/api-client/wow/hooks/useGuildRateLimitHold";
import { act, renderHook } from "@testing-library/react-native";

/** The clock moves a few milliseconds between two calls, so the wait is checked to the second. */
function expectAbout30Seconds(msLeft: number) {
  expect(msLeft).toBeGreaterThan(29_000);
  expect(msLeft).toBeLessThanOrEqual(30_000);
}

describe("the wait after a 429", () => {
  it("counts down from the wait it was given", async () => {
    const { result } = await renderHook(() => useGuildRateLimitHold());
    expect(result.current.msLeft).toBe(0);
    await act(async () => result.current.hold(30));
    expectAbout30Seconds(result.current.msLeft);
  });

  it("is not cut short by a later, shorter wait", async () => {
    const { result } = await renderHook(() => useGuildRateLimitHold());
    await act(async () => result.current.hold(30));
    await act(async () => result.current.hold(3));
    expectAbout30Seconds(result.current.msLeft);
  });

  it("is lengthened by a later, longer one", async () => {
    const { result } = await renderHook(() => useGuildRateLimitHold());
    await act(async () => result.current.hold(3));
    await act(async () => result.current.hold(30));
    expectAbout30Seconds(result.current.msLeft);
  });
});
