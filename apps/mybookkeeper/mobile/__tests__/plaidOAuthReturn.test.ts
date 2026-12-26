import { redirectSystemPath } from "../app/+native-intent";

describe("the app's handling of an OAuth bank's return to Plaid Link on the iPhone", () => {
  it.each([
    "https://mybookkeeper.myfreeapps.org/mobile/plaid-oauth?oauth_state_id=0a1b2c",
    "https://mybookkeeper.myfreeapps.org/mobile/plaid-oauth",
    "/mobile/plaid-oauth?oauth_state_id=0a1b2c",
  ])("stays where it is for %s, which Plaid's SDK finishes Link from", (path) => {
    expect(redirectSystemPath({ path, initial: false })).toBeNull();
  });

  it("lands on Financial Accounts when the link opens the app cold, since Link's session is gone", () => {
    expect(redirectSystemPath({ path: "https://mybookkeeper.myfreeapps.org/mobile/plaid-oauth?oauth_state_id=0a1b2c", initial: true })).toBe("/financial-accounts");
  });

  it.each(["/mobile/plaid-oauth-later", "/plaid-oauth", "https://mybookkeeper.myfreeapps.org/financial-accounts"])("leaves other links alone: %s", (path) => {
    expect(redirectSystemPath({ path, initial: false })).toBe(path);
  });

  it("goes by the host iOS ties the app to, even when the website address is pointed elsewhere", () => {
    const saved = process.env.EXPO_PUBLIC_WEB_BASE_URL;
    process.env.EXPO_PUBLIC_WEB_BASE_URL = "https://staging.example.test";
    try {
      jest.isolateModules(() => {
        const { redirectSystemPath: fresh } = jest.requireActual<typeof import("../app/+native-intent")>("../app/+native-intent");
        expect(fresh({ path: "https://mybookkeeper.myfreeapps.org/mobile/plaid-oauth?oauth_state_id=0a1b2c", initial: false })).toBeNull();
      });
    } finally {
      if (saved === undefined) delete process.env.EXPO_PUBLIC_WEB_BASE_URL;
      else process.env.EXPO_PUBLIC_WEB_BASE_URL = saved;
    }
  });
});
