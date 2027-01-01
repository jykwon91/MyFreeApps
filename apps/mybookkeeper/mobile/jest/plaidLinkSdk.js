/* global jest */
// react-native-plaid-link-sdk looks up its native module as soon as it's imported, which doesn't exist under Jest,
// so every test gets test-support/fakePlaidLinkSdk: it keeps the sessions the app starts, for a test to finish or leave.
jest.mock("react-native-plaid-link-sdk", () => jest.requireActual("../test-support/fakePlaidLinkSdk"));
