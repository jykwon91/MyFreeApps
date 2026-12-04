import { gameDataLine } from "../src/utils/gameDataLine";

describe("the game data line", () => {
  it("names the patch, the build and the day, which doesn't shift west of UTC", () => {
    // jest.config.js sets this zone: there, midnight UTC is still the day before.
    expect(new Date("2026-11-23").getDate()).toBe(22);
    expect(gameDataLine({ clientBuild: "1.60.1.71037", refreshedOn: "2026-11-23" })).toBe(
      "Game data in this app version: patch 1.60.1 (build 71037), from Nov 23, 2026",
    );
  });
});
