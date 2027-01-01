import { MIN_TOUCH_TARGET } from "../theme/touchTarget";

const APPLE_MIN_POINTS = 44;
const ANDROID_MIN_DP = 48;

describe("MIN_TOUCH_TARGET", () => {
  it("meets both platforms' minimums", () => {
    expect(MIN_TOUCH_TARGET).toBeGreaterThanOrEqual(Math.max(APPLE_MIN_POINTS, ANDROID_MIN_DP));
  });
});
