import { API_BASE_URL } from "../src/constants/api";
import { GAMES } from "../test-support/gameFixtures";
import { allowUnmockedFetch, unmockedFetches } from "../test-support/unmockedFetch";

describe("the network guard every test runs under", () => {
  it("answers the games list with its default fixture", async () => {
    const response = await fetch(`${API_BASE_URL}/games`);
    expect(await response.json()).toEqual(GAMES);
    expect(unmockedFetches()).toEqual([]);
  });

  it("refuses a call nothing mocked, naming its address, and records it for the check after the test", async () => {
    const address = `${API_BASE_URL}/wow/never-mocked?x=1`;
    await expect(fetch(address)).rejects.toThrow(`Unmocked network call: ${address}`);
    expect(unmockedFetches()).toEqual([address]);
    // This test expected the failure: without the opt-out, the check after it would fail the test.
    allowUnmockedFetch();
  });

  it("starts the next test with nothing recorded", () => {
    expect(unmockedFetches()).toEqual([]);
  });
});
