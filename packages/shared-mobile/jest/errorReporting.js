/* global jest */
// The phone sends its errors to the app's server; under Jest there is none, so a report goes nowhere.
// A test of the reporter itself calls jest.unmock on this module and fakes fetch instead.
jest.mock("../src/errorReporting/sendClientErrorReport", () => ({ sendClientErrorReport: jest.fn(async () => "sent") }));
