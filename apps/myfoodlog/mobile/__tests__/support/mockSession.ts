/** The app's session as a signed-in phone has it, for screens that only need the module to load. */
export const MOCK_SESSION = {
  session: {
    tokenStore: { get: () => null, set: () => {}, clear: () => {} },
    refreshSession: () => Promise.resolve("unavailable"),
    currentAccount: () => "a@example.com",
    getState: () => ({ status: "signedIn", email: "a@example.com", sessionId: "s" }),
    subscribe: () => () => {},
  },
};
