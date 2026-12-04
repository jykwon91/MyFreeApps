import type { ClientErrorReport } from "@platform/core/types/clientError/client-error-report";
import { keepErrorReports, takeKeptErrorReports } from "../errorReporting/pendingErrorReports";
import { File, resetFakeFiles } from "../../test-support/fakeFileSystem";

jest.mock("expo-file-system", () => jest.requireActual("../../test-support/fakeFileSystem"));

const NOW = new Date("2026-12-04T12:00:00Z");
const REPORT: ClientErrorReport = { platform: "ios", kind: "fatal", message: "boom", tags: {}, occurred_at: NOW.toISOString() };

beforeEach(() => {
  resetFakeFiles();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("kept error reports", () => {
  it("are on disk as soon as they're kept, since a fatal error ends the app", () => {
    keepErrorReports([REPORT]);
    expect(takeKeptErrorReports(NOW)).toEqual([REPORT]);
  });

  it("are given up without throwing when the phone refuses the save", () => {
    jest.spyOn(File.prototype, "writeSync").mockImplementation(() => {
      throw new Error("disk full");
    });
    expect(() => keepErrorReports([REPORT])).not.toThrow();
    expect(takeKeptErrorReports(NOW)).toEqual([]);
  });
});
