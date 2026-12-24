import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { LINKEDIN_UPLOAD_MAX_BYTES } from "@myjobhunter/api-client/constants/linkedInUploadLimits";
import { PHONE_CONNECTIONS_MESSAGES as PHONE } from "../src/constants/connections";
import { connectionsFileProblem } from "../src/lib/connectionsFileProblem";
import { connectionsImportFailure } from "../src/lib/connectionsImportFailure";

describe("connectionsFileProblem", () => {
  it.each(["Connections.csv", "Basic_LinkedInDataExport.zip", "EXPORT.ZIP"])("accepts %s", (name) => {
    expect(connectionsFileProblem({ name, size: 10 })).toBeNull();
  });

  it("leaves a file whose size the picker didn't say to the server", () => {
    expect(connectionsFileProblem({ name: "Connections.csv" })).toBeNull();
  });

  it("accepts a file at the limit and refuses one byte over, saying how to get just the CSV", () => {
    expect(connectionsFileProblem({ name: "Connections.csv", size: LINKEDIN_UPLOAD_MAX_BYTES })).toBeNull();
    expect(connectionsFileProblem({ name: "Connections.csv", size: LINKEDIN_UPLOAD_MAX_BYTES + 1 })).toBe(`${MESSAGES.tooLarge} ${PHONE.unzipHint}`);
  });

  it("refuses an empty file and another type", () => {
    expect(connectionsFileProblem({ name: "Connections.csv", size: 0 })).toBe(MESSAGES.emptyFile);
    expect(connectionsFileProblem({ name: "contacts.xlsx", size: 5 })).toBe(MESSAGES.wrongType);
    expect(connectionsFileProblem({ name: "contacts.csv.exe", size: 5 })).toBe(MESSAGES.wrongType);
  });
});

describe("connectionsImportFailure", () => {
  const NO_ANSWER = [{ status: undefined, data: "Network Error" }, { status: "FETCH_ERROR" }, { status: "TIMEOUT_ERROR" }, { status: 504, data: "Gateway Timeout" }];

  it.each(NO_ANSWER)("says the import may still finish and that sending it again replaces rather than adds (%j)", (error) => {
    expect(connectionsImportFailure(error)).toBe(MESSAGES.noAnswer);
  });

  it("says the rate limit's own line, and how to get a smaller file after a 413", () => {
    expect(connectionsImportFailure({ status: 429, data: { detail: "Too many requests" } })).toBe(MESSAGES.rateLimited);
    expect(connectionsImportFailure({ status: 413, data: { detail: "x" } })).toBe(`${MESSAGES.tooLarge} ${PHONE.unzipHint}`);
  });

  it("gives the server's reason for a refusal, and never a server fault's words", () => {
    expect(connectionsImportFailure({ status: 400, data: { detail: MESSAGES.wrongType } })).toBe(`${MESSAGES.importFailed}: ${MESSAGES.wrongType}`);
    expect(connectionsImportFailure({ status: 400, data: {} })).toBe(`${MESSAGES.importFailed}. ${PHONE.tryAgainOffer}`);
    expect(connectionsImportFailure({ status: 500, data: { detail: "Traceback: boom" } })).toBe(`${MESSAGES.importFailed}. ${PHONE.tryAgainOffer}`);
  });
});
