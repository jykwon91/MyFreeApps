import { cleanup } from "@testing-library/react-native";

/** True while Jest's fake clock is installed: its timers carry the clock they belong to. */
function hasFakeTimers(): boolean {
  return "clock" in setTimeout;
}

// A test that leaves a fake clock installed drops whatever was pending on it when the next test
// replaces the clock. Among those can be the timer Redux Toolkit notifies screens of store updates
// on, queued as a test's screen unmounts; once it's dropped, later screens in that file never hear
// from the shared store again. So once each test has unmounted, any fake timers are run out.
afterEach(async () => {
  await cleanup();
  if (hasFakeTimers()) jest.runAllTimers();
});
