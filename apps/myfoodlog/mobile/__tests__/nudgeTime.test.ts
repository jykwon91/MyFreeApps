import { fallbackNudgeTime, isQuietHour, nudgeTimeAfterExit, outOfQuietHours } from "../src/utils/nudgeTime";

// Built from local parts, as the rules read the clock in the owner's own zone.
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);
const MINUTE = 60_000;

describe("quiet hours", () => {
  it.each([
    [22, 0, true],
    [23, 59, true],
    [0, 0, true],
    [7, 59, true],
    [8, 0, false],
    [12, 0, false],
    [21, 59, false],
  ])("%i:%i is quiet: %s", (hour, minute, expected) => {
    expect(isQuietHour(at(30, hour, minute))).toBe(expected);
  });

  it("holds an evening time until 8 the next morning, and an early-morning one until 8 the same morning", () => {
    expect(outOfQuietHours(at(30, 22, 30))).toEqual(at(31, 8));
    expect(outOfQuietHours(at(31, 3, 15))).toEqual(at(31, 8));
  });

  it("leaves a time outside quiet hours alone", () => {
    expect(outOfQuietHours(at(30, 14, 5))).toEqual(at(30, 14, 5));
  });

  it("rolls over the end of a month", () => {
    expect(outOfQuietHours(new Date(2026, 11, 31, 23, 0))).toEqual(new Date(2027, 0, 1, 8));
  });
});

describe("when the reminder goes off after the owner leaves", () => {
  it("is 45 minutes after logging when they leave soon after", () => {
    const logged = at(30, 12, 0);
    expect(nudgeTimeAfterExit(logged, at(30, 12, 20))).toEqual(at(30, 12, 45));
  });

  it("is 10 minutes after leaving when they stayed longer than that", () => {
    const logged = at(30, 12, 0);
    expect(nudgeTimeAfterExit(logged, at(30, 13, 30))).toEqual(new Date(at(30, 13, 30).getTime() + 10 * MINUTE));
  });

  it("is exactly the later of the two when they are equal", () => {
    expect(nudgeTimeAfterExit(at(30, 12, 0), at(30, 12, 35))).toEqual(at(30, 12, 45));
  });

  it("waits for the morning when it falls in quiet hours", () => {
    expect(nudgeTimeAfterExit(at(30, 20, 0), at(30, 21, 55))).toEqual(at(31, 8));
  });

  it("is not held back at the last minute before quiet hours begin", () => {
    expect(nudgeTimeAfterExit(at(30, 20, 0), at(30, 21, 40))).toEqual(at(30, 21, 50));
  });
});

describe("the timed reminder, where there is no geofence", () => {
  it("is 90 minutes after logging", () => {
    expect(fallbackNudgeTime(at(30, 12, 0))).toEqual(at(30, 13, 30));
  });

  it("waits for the morning too", () => {
    expect(fallbackNudgeTime(at(30, 21, 0))).toEqual(at(31, 8));
  });
});
