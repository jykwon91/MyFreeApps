import { errorName } from "../utils/errorName";

describe("errorName", () => {
  it("is the kind of an error, never its message, which could carry what the owner wrote", () => {
    class SQLiteError extends Error {
      name = "SQLiteError";
    }
    expect(errorName(new SQLiteError("near 'Sample Noodle House': syntax error"))).toBe("SQLiteError");
  });

  it("is the type of anything else that was thrown", () => {
    expect(errorName("text")).toBe("string");
    expect(errorName(undefined)).toBe("undefined");
  });
});
