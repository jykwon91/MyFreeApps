/** A day late in the year the fixtures are dated, so screens show their dates without a year. */
export const FIXTURE_TODAY = new Date(2026, 10, 15, 12);

/**
 * Holds `new Date()` at FIXTURE_TODAY for every test in the file. Screens name the year only for a date
 * outside the current one, and look back from today, so fixed fixtures need a fixed today. Only the date
 * is faked: timers stay real.
 */
export function pinToday(): void {
  beforeEach(() => {
    jest.useFakeTimers({
      now: FIXTURE_TODAY,
      doNotFake: [
        "cancelAnimationFrame",
        "cancelIdleCallback",
        "clearImmediate",
        "clearInterval",
        "clearTimeout",
        "hrtime",
        "nextTick",
        "performance",
        "queueMicrotask",
        "requestAnimationFrame",
        "requestIdleCallback",
        "setImmediate",
        "setInterval",
        "setTimeout",
      ],
    });
  });
  afterAll(() => {
    jest.useRealTimers();
  });
}
