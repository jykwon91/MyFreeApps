import { baseApi } from "@platform/ui";
import "@myquicklist/api-client/store/entriesApi";
import "@myquicklist/api-client/store/listsApi";
import { describe, expect, it } from "vitest";

// The web store mounts `baseApi` from @platform/ui and the endpoints are injected
// through @platform/core. A second copy of core would leave every hook unmounted.
describe("the quick-list API client", () => {
  it("injects into the baseApi the web store mounts", () => {
    expect(Object.keys(baseApi.endpoints)).toEqual(expect.arrayContaining(["getLists", "listEntries", "captureEntry"]));
  });
});
