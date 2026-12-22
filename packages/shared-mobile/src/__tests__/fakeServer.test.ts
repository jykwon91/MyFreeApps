import api from "@platform/core/lib/api";
import { _resetPlatformForTests, configurePlatform } from "@platform/core/platform/configurePlatform";
import { createMobileSession } from "../auth/createMobileSession";
import { serve } from "../../test-support/fakeServer";

jest.mock("expo-secure-store", () => jest.requireActual("../../test-support/memorySecureStore"));
jest.mock("expo-application", () => jest.requireActual("../../test-support/fakeApplication"));
jest.mock("expo-device", () => ({ deviceName: "Test Phone", modelName: "Pixel" }));

beforeEach(() => {
  _resetPlatformForTests();
  const session = createMobileSession();
  configurePlatform({
    baseURL: "https://api.test",
    tokenStore: session.tokenStore,
    orgStore: { get: () => null },
    isOnLogin: () => false,
    refreshSession: session.refreshSession,
    currentAccount: session.currentAccount,
  });
});

/** The test server behaves as axios does for the parts the screens rely on: headers, and a request the caller aborts. */
describe("the fake server", () => {
  it("returns the reply's headers, so a screen can read Retry-After", async () => {
    serve({ "GET /limited": () => ({ status: 429, data: { detail: "limited" }, headers: { "retry-after": "7" } }) });
    await expect(api.get("/limited")).rejects.toMatchObject({ response: { status: 429, headers: { "retry-after": "7" } } });
  });

  it("rejects a request aborted while waiting, as canceled", async () => {
    serve({ "GET /slow": () => new Promise(() => undefined) });
    const controller = new AbortController();
    const pending = api.get("/slow", { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: "ERR_CANCELED" });
  });

  it("neither runs nor records a request aborted before it was sent", async () => {
    const route = jest.fn(() => ({ status: 200, data: {} }));
    const sent = serve({ "GET /never": route });
    const controller = new AbortController();
    controller.abort();
    await expect(api.get("/never", { signal: controller.signal })).rejects.toMatchObject({ code: "ERR_CANCELED" });
    expect(route).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it("stops listening for an abort once the answer has come", async () => {
    serve({ "GET /fast": () => ({ status: 200, data: { ok: true } }) });
    const controller = new AbortController();
    const remove = jest.spyOn(controller.signal, "removeEventListener");
    await expect(api.get("/fast", { signal: controller.signal })).resolves.toMatchObject({ data: { ok: true } });
    expect(remove).toHaveBeenCalledWith("abort", expect.any(Function));
  });
});
