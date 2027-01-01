import { apiHost } from "../src/utils/apiHost";

describe("apiHost", () => {
  it("keeps the host and port, and drops the path", () => {
    expect(apiHost("http://10.0.2.2:8012/api")).toBe("10.0.2.2:8012");
    expect(apiHost("https://myquicklist.myfreeapps.org/api")).toBe("myquicklist.myfreeapps.org");
  });
});
