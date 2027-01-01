import { subscribe } from "@platform/ui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onStoredElsewhere, readStored, readStoredText, removeStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { reloadApp } from "@mygamingassistant/api-client/wow/lib/platform/reloadApp";
import { readVisitText, removeVisitText, writeVisitText } from "@mygamingassistant/api-client/wow/lib/platform/visitStorage";
import { showError, showSuccess } from "@mygamingassistant/api-client/wow/lib/platform/notify";
import { configureWowPlatform, getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { webPlatform } from "@/games/wow-forever/web/webPlatform";

const KEY = "mga.wowForever.test";
const asNumber = (raw: unknown) => (typeof raw === "number" ? raw : null);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  configureWowPlatform(webPlatform);
  localStorage.clear();
  sessionStorage.clear();
});

describe("getWowPlatform", () => {
  it("says what to call when the app never set it", async () => {
    vi.resetModules();
    const fresh = await import("@mygamingassistant/api-client/wow/lib/platform/wowPlatform");
    expect(() => fresh.getWowPlatform()).toThrow("configureWowPlatform()");
  });
});

describe("deviceStorage", () => {
  it("saves, reads and removes JSON under the given key", () => {
    writeStored(KEY, 7);
    expect(localStorage.getItem(KEY)).toBe("7");
    expect(readStoredText(KEY)).toBe("7");
    expect(readStored(KEY, asNumber, 0)).toBe(7);
    removeStored(KEY);
    expect(readStoredText(KEY)).toBeNull();
    expect(readStored(KEY, asNumber, 0)).toBe(0);
  });

  it("falls back on text that isn't JSON and on a value the caller rejects", () => {
    localStorage.setItem(KEY, "{broken");
    expect(readStored(KEY, asNumber, 3)).toBe(3);
    localStorage.setItem(KEY, '"seven"');
    expect(readStored(KEY, asNumber, 3)).toBe(3);
  });

  it("keeps working when the browser blocks storage", () => {
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(blocked);
    expect(readStored(KEY, asNumber, 5)).toBe(5);
    expect(() => writeStored(KEY, 1)).not.toThrow();
    expect(() => removeStored(KEY)).not.toThrow();
  });
});

describe("visitStorage", () => {
  it("keeps text as given, for this tab only", () => {
    writeVisitText(KEY, "typed so far");
    expect(sessionStorage.getItem(KEY)).toBe("typed so far");
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(readVisitText(KEY)).toBe("typed so far");
    removeVisitText(KEY);
    expect(sessionStorage.getItem(KEY)).toBeNull();
    expect(readVisitText(KEY)).toBeNull();
  });

  it("keeps working when the browser blocks storage", () => {
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(blocked);
    expect(readVisitText(KEY)).toBeNull();
    expect(() => writeVisitText(KEY, "x")).not.toThrow();
    expect(() => removeVisitText(KEY)).not.toThrow();
  });
});

describe("onStoredElsewhere", () => {
  const changed = (key: string | null) => window.dispatchEvent(new StorageEvent("storage", { key }));

  it("hears its own keys and a full clear, nothing else, until it is stopped", () => {
    const listener = vi.fn();
    const stop = onStoredElsewhere([KEY, "other"], listener);
    changed("someone.elses.key");
    expect(listener).not.toHaveBeenCalled();
    changed(KEY);
    changed("other");
    changed(null);
    expect(listener).toHaveBeenCalledTimes(3);
    stop();
    changed(KEY);
    expect(listener).toHaveBeenCalledTimes(3);
  });
});

/** The website's walk file loader, which the website always has. */
function walkFile(mapId: number): Promise<ArrayBuffer> {
  const { walkGraph } = getWowPlatform().dataFiles;
  if (walkGraph === null) throw new Error("the website carries walk graphs");
  return walkGraph(mapId);
}

describe("the website's data files", () => {
  let fetchFile: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchFile = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchFile);
  });

  it.each([
    ["items", "items/items.json"],
    ["itemCategories", "items/itemCategories.json"],
    ["gearFacts", "gear/gearFacts.json"],
    ["gearSources", "gear/classic/gearSources.json"],
  ] as const)("%s fetches %s", async (name, path) => {
    await getWowPlatform().dataFiles[name]();
    expect(fetchFile).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(path));
  });

  it("reports the HTTP status of a failed fetch, and asks again the next time", async () => {
    fetchFile.mockResolvedValueOnce({ ok: false, status: 503 });
    await expect(getWowPlatform().dataFiles.items()).rejects.toThrow("HTTP 503");
    await expect(getWowPlatform().dataFiles.items()).resolves.toEqual({});
  });

  it("walkGraph fetches the continent's walk file and hands its bytes over", async () => {
    const bytes = new Uint8Array([1, 2, 3]).buffer;
    fetchFile.mockResolvedValueOnce({ ok: true, arrayBuffer: async () => bytes });
    await expect(walkFile(1)).resolves.toBe(bytes);
    expect(fetchFile).toHaveBeenCalledExactlyOnceWith("/wow-walk/1.walk");
  });

  it("waits for every walk file, with no deadline", () => {
    expect(getWowPlatform().dataFiles.walkGraphDeadlineMs).toBeNull();
  });

  it("walkGraph reports the HTTP status of a failed fetch", async () => {
    fetchFile.mockResolvedValueOnce({ ok: false, status: 404 });
    await expect(walkFile(0)).rejects.toThrow("walk graph 0: HTTP 404");
  });
});

describe("the website's other platform members", () => {
  it("shows toasts through the shared toast store", () => {
    const seen: string[] = [];
    const stop = subscribe((toast) => seen.push(`${toast.variant}: ${toast.message}`));
    showSuccess("saved");
    showError("not saved");
    stop();
    expect(seen).toEqual(["success: saved", "error: not saved"]);
  });

  it("takes the captcha site key from the build", () => {
    vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "site-key");
    expect(getWowPlatform().turnstileSiteKey()).toBe("site-key");
    vi.unstubAllEnvs();
  });

  it("makes v4 UUIDs", () => {
    expect(getWowPlatform().randomUuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("preloads a picture by asking for it", () => {
    const asked: string[] = [];
    vi.stubGlobal(
      "Image",
      class {
        set src(url: string) {
          asked.push(url);
        }
      },
    );
    getWowPlatform().preloadImage("/map.webp");
    expect(asked).toEqual(["/map.webp"]);
  });
});

describe("reloadApp", () => {
  it("restarts through the app's platform", () => {
    const reload = vi.fn();
    configureWowPlatform({ ...webPlatform, reloadApp: reload });
    reloadApp();
    expect(reload).toHaveBeenCalledOnce();
  });
});
