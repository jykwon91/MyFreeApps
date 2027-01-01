import { decodeWalkGraph } from "@mygamingassistant/api-client/wow/worldMap/walkGraph";
import { MAX_WALK_FILE_BYTES, MAX_WALK_GRAPH_BYTES } from "@mygamingassistant/api-client/wow/worldMap/walkFile";
import { WalkFileVersionError } from "@mygamingassistant/api-client/wow/worldMap/WalkFileVersionError";
import { reportClientError } from "@platform/mobile";
import { readFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { WEB_BASE_URL } from "../src/constants/api";
import { WALK_INFLATE_CHUNK_BYTES } from "../src/constants/wowPlatform";
import { loadWalkFile, resetWalkFileRevalidation, settleWalkFileRefreshes } from "../src/lib/wowPlatform/loadWalkFile";
import { inflateWalkFile } from "../src/utils/inflateWalkFile";
import { fakeByteFile, fakeByteFileUris, failFakeWritesTo, putFakeByteFile, resetFakeByteFiles } from "../test-support/fakeByteFileSystem";

jest.mock("expo-file-system", () => jest.requireActual("../test-support/fakeByteFileSystem"));
jest.mock("@platform/mobile", () => ({ ...jest.requireActual("@platform/mobile"), reportClientError: jest.fn() }));

const PUBLIC = new URL("../../frontend/public/wow-walk/", `file://${__dirname}/`);

function walkFile(mapId: number): Uint8Array {
  return new Uint8Array(readFileSync(new URL(`${mapId}.walk`, PUBLIC)));
}

function inflated(mapId: number): Buffer {
  return gunzipSync(readFileSync(new URL(`${mapId}.walk`, PUBLIC)));
}

function sameBytes(buffer: ArrayBuffer, expected: Buffer): boolean {
  return Buffer.compare(Buffer.from(buffer), expected) === 0;
}

const URL_2991 = `${WEB_BASE_URL}/wow-walk/2991.walk`;
const BODY_2991 = walkFile(2991);

function answer(body: Uint8Array, headers: Record<string, string> = {}, status = 200): Response {
  const buffer = body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer;
  return { ok: status >= 200 && status < 300, status, headers: new Headers(headers), arrayBuffer: async () => buffer } as unknown as Response;
}

let fetchMock: jest.SpiedFunction<typeof fetch>;

beforeEach(() => {
  resetFakeByteFiles();
  resetWalkFileRevalidation();
  jest.mocked(reportClientError).mockClear();
  fetchMock = jest.spyOn(globalThis, "fetch");
});

afterEach(() => {
  fetchMock.mockRestore();
});

describe("inflating a walk file", () => {
  it("gives back exactly what gunzip does, for a file longer than one piece", async () => {
    const whole = walkFile(0);
    expect(whole.length).toBeGreaterThan(WALK_INFLATE_CHUNK_BYTES * 2);
    expect(sameBytes(await inflateWalkFile(whole, 0), inflated(0))).toBe(true);
  });

  it("decodes into the graph of its own continent", async () => {
    const graph = decodeWalkGraph(await inflateWalkFile(BODY_2991, 2991));
    expect(graph.mapId).toBe(2991);
    expect(graph.size).toBeGreaterThan(0);
  });

  it("passes a file the server already inflated, and refuses what isn't a whole walk file", async () => {
    expect(sameBytes(await inflateWalkFile(new Uint8Array(inflated(2991)), 2991), inflated(2991))).toBe(true);
    await expect(inflateWalkFile(BODY_2991.subarray(0, BODY_2991.length - 40), 2991)).rejects.toThrow();
    await expect(inflateWalkFile(new Uint8Array([0x1f, 0x8b, 0, 1, 2, 3, 4, 5]), 2991)).rejects.toThrow();
    await expect(inflateWalkFile(new TextEncoder().encode("<html>not found</html>"), 2991)).rejects.toThrow("too short");
    await expect(inflateWalkFile(new Uint8Array(MAX_WALK_FILE_BYTES + 1), 2991)).rejects.toThrow("too big");
    await expect(inflateWalkFile(walkFile(309), 2991)).rejects.toThrow("another map");
  });
});

describe("a file that inflates far past its size", () => {
  it("is refused once it has inflated past the cap, though its download is a few kilobytes", async () => {
    const bomb = new Uint8Array(gzipSync(new Uint8Array(MAX_WALK_GRAPH_BYTES + 1024 * 1024)));
    expect(bomb.length).toBeLessThan(WALK_INFLATE_CHUNK_BYTES * 4);
    await expect(inflateWalkFile(bomb, 2991)).rejects.toThrow("inflates too big");
  });
});

describe("loading a walk file", () => {
  it("fetches it from the website once, inflated, and keeps it with the website's marks", async () => {
    fetchMock.mockResolvedValueOnce(answer(BODY_2991, { ETag: '"a1"', "Last-Modified": "Wed, 01 Jan 2026 00:00:00 GMT" }));
    const graph = await loadWalkFile(2991);
    expect(sameBytes(graph, inflated(2991))).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(URL_2991);
    expect(fakeByteFileUris().sort()).toEqual(["cache:/wow-walk/2991.json", "cache:/wow-walk/2991.walk"]);
    expect(JSON.parse(new TextDecoder().decode(fakeByteFile("cache:/wow-walk/2991.json")))).toEqual({ etag: '"a1"', lastModified: "Wed, 01 Jan 2026 00:00:00 GMT", length: BODY_2991.length });
  });

  it("reads a kept file with no wait for the network, then asks the website once whether it changed", async () => {
    fetchMock.mockResolvedValueOnce(answer(BODY_2991, { ETag: '"a1"' }));
    await loadWalkFile(2991);
    fetchMock.mockClear();
    fetchMock.mockResolvedValueOnce(answer(new Uint8Array(), {}, 304));
    expect(sameBytes(await loadWalkFile(2991), inflated(2991))).toBe(true);
    await settleWalkFileRefreshes();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({ "If-None-Match": '"a1"' });
    await loadWalkFile(2991);
    await settleWalkFileRefreshes();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks with the file's date when the website gave no tag", async () => {
    fetchMock.mockResolvedValueOnce(answer(BODY_2991, { "Last-Modified": "Wed, 01 Jan 2026 00:00:00 GMT" }));
    await loadWalkFile(2991);
    resetWalkFileRevalidation();
    fetchMock.mockResolvedValueOnce(answer(new Uint8Array(), {}, 304));
    await loadWalkFile(2991);
    await settleWalkFileRefreshes();
    expect(fetchMock.mock.calls[1][1]?.headers).toEqual({ "If-Modified-Since": "Wed, 01 Jan 2026 00:00:00 GMT" });
  });

  it("replaces a kept file with the website's newer one for next time", async () => {
    fetchMock.mockResolvedValueOnce(answer(BODY_2991, { ETag: '"a1"' }));
    await loadWalkFile(2991);
    const edited = Buffer.from(inflated(2991));
    edited[edited.length - 1] ^= 1;
    const newer = new Uint8Array(gzipSync(edited));
    expect(newer).not.toEqual(BODY_2991);
    fetchMock.mockResolvedValueOnce(answer(newer, { ETag: '"a2"' }));
    await loadWalkFile(2991);
    await settleWalkFileRefreshes();
    expect(fakeByteFile("cache:/wow-walk/2991.walk")).toEqual(newer);
    expect(JSON.parse(new TextDecoder().decode(fakeByteFile("cache:/wow-walk/2991.json"))).etag).toBe('"a2"');
  });

  it("works offline with a kept file: the website not answering changes nothing and says nothing", async () => {
    fetchMock.mockResolvedValueOnce(answer(BODY_2991, { ETag: '"a1"' }));
    await loadWalkFile(2991);
    fetchMock.mockRejectedValueOnce(new TypeError("Network request failed"));
    expect(sameBytes(await loadWalkFile(2991), inflated(2991))).toBe(true);
    await settleWalkFileRefreshes();
    expect(fakeByteFile("cache:/wow-walk/2991.walk")).toEqual(BODY_2991);
    expect(reportClientError).not.toHaveBeenCalled();
  });

  it("says so when the website answers a check of a kept file with one that can't be used, and keeps the kept one", async () => {
    fetchMock.mockResolvedValueOnce(answer(BODY_2991, { ETag: '"a1"' }));
    await loadWalkFile(2991);
    resetWalkFileRevalidation();
    fetchMock.mockResolvedValueOnce(answer(BODY_2991.slice(0, 600), { ETag: '"a2"' }));
    expect(sameBytes(await loadWalkFile(2991), inflated(2991))).toBe(true);
    await settleWalkFileRefreshes();
    expect(reportClientError).toHaveBeenCalledTimes(1);
    expect(reportClientError).toHaveBeenCalledWith(expect.objectContaining({ code: "wow_walk_refresh_failed" }));
    expect(fakeByteFile("cache:/wow-walk/2991.walk")).toEqual(BODY_2991);
  });

  it("says nothing when the website is failing on its own side during a check of a kept file, nor of a layout it can't read", async () => {
    fetchMock.mockResolvedValueOnce(answer(BODY_2991, { ETag: '"a1"' }));
    await loadWalkFile(2991);
    resetWalkFileRevalidation();
    fetchMock.mockResolvedValueOnce(answer(new Uint8Array(), {}, 503));
    await loadWalkFile(2991);
    await settleWalkFileRefreshes();
    resetWalkFileRevalidation();
    const newer = new Uint8Array(inflated(2991));
    new DataView(newer.buffer).setUint16(4, 99, true);
    fetchMock.mockResolvedValueOnce(answer(newer));
    await loadWalkFile(2991);
    await settleWalkFileRefreshes();
    expect(reportClientError).not.toHaveBeenCalled();
    expect(fakeByteFile("cache:/wow-walk/2991.walk")).toEqual(BODY_2991);
  });

  it("says nothing when a check of a kept file times out", async () => {
    fetchMock.mockResolvedValueOnce(answer(BODY_2991, { ETag: '"a1"' }));
    await loadWalkFile(2991);
    resetWalkFileRevalidation();
    fetchMock.mockRejectedValueOnce(Object.assign(new Error("aborted"), { name: "AbortError" }));
    await loadWalkFile(2991);
    await settleWalkFileRefreshes();
    expect(reportClientError).not.toHaveBeenCalled();
  });

  it("fails when there is nothing kept and the network fails, and tries again the next time", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Network request failed"));
    await expect(loadWalkFile(2991)).rejects.toThrow("the website didn't answer");
    expect(fakeByteFileUris()).toEqual([]);
    fetchMock.mockResolvedValueOnce(answer(BODY_2991));
    expect(sameBytes(await loadWalkFile(2991), inflated(2991))).toBe(true);
  });

  it("fails with the layout error, not a generic one, on a file of a layout newer than the app reads", async () => {
    const newer = new Uint8Array(inflated(2991));
    new DataView(newer.buffer).setUint16(4, 99, true);
    fetchMock.mockResolvedValueOnce(answer(newer));
    await expect(loadWalkFile(2991)).rejects.toBeInstanceOf(WalkFileVersionError);
    expect(fakeByteFileUris()).toEqual([]);
  });

  it("refuses a file its Content-Length says is past the cap without reading it", async () => {
    const body = jest.fn(async () => new ArrayBuffer(0));
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, headers: new Headers({ "Content-Length": String(MAX_WALK_FILE_BYTES + 1) }), arrayBuffer: body } as unknown as Response);
    await expect(loadWalkFile(2991)).rejects.toThrow("too big");
    expect(body).not.toHaveBeenCalled();
  });

  it("stops reading a body of unannounced length at the cap", async () => {
    const piece = new Uint8Array(MAX_WALK_FILE_BYTES / 2 + 1);
    const read = jest.fn().mockResolvedValue({ done: false, value: piece });
    const cancel = jest.fn(async () => undefined);
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, headers: new Headers(), body: { getReader: () => ({ read, cancel }) } } as unknown as Response);
    await expect(loadWalkFile(2991)).rejects.toThrow("too big");
    expect(read).toHaveBeenCalledTimes(2);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("fails on an HTTP error and on a file past the size cap, keeping nothing", async () => {
    fetchMock.mockResolvedValueOnce(answer(new Uint8Array(), {}, 404));
    await expect(loadWalkFile(2991)).rejects.toThrow("HTTP 404");
    fetchMock.mockResolvedValueOnce(answer(new Uint8Array(MAX_WALK_FILE_BYTES + 1)));
    await expect(loadWalkFile(2991)).rejects.toThrow("too big");
    expect(fakeByteFileUris()).toEqual([]);
  });

  it("drops a damaged kept file and fetches it once, reporting it", async () => {
    const damaged = BODY_2991.slice(0, 600);
    putFakeByteFile("cache:/wow-walk/2991.walk", damaged);
    putFakeByteFile("cache:/wow-walk/2991.json", new TextEncoder().encode(JSON.stringify({ etag: '"a1"', lastModified: null, length: damaged.length })));
    fetchMock.mockResolvedValueOnce(answer(BODY_2991, { ETag: '"a2"' }));
    expect(sameBytes(await loadWalkFile(2991), inflated(2991))).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({});
    expect(reportClientError).toHaveBeenCalledWith(expect.objectContaining({ code: "wow_walk_cache_damaged" }));
    expect(fakeByteFile("cache:/wow-walk/2991.walk")).toEqual(BODY_2991);
  });

  it("never loops on a bad file: a kept one that's damaged and a fetched one that's damaged too fail after one fetch", async () => {
    const damaged = BODY_2991.slice(0, 600);
    putFakeByteFile("cache:/wow-walk/2991.walk", damaged);
    putFakeByteFile("cache:/wow-walk/2991.json", new TextEncoder().encode(JSON.stringify({ etag: null, lastModified: null, length: damaged.length })));
    fetchMock.mockResolvedValueOnce(answer(damaged));
    await expect(loadWalkFile(2991)).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fakeByteFileUris()).toEqual([]);
  });

  it("treats a write that was cut off (the file, but not its marks, or the wrong length) as nothing kept", async () => {
    putFakeByteFile("cache:/wow-walk/2991.walk", BODY_2991);
    fetchMock.mockResolvedValueOnce(answer(BODY_2991));
    await loadWalkFile(2991);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    putFakeByteFile("cache:/wow-walk/2991.json", new TextEncoder().encode(JSON.stringify({ etag: null, lastModified: null, length: BODY_2991.length - 1 })));
    fetchMock.mockResolvedValueOnce(answer(BODY_2991));
    await loadWalkFile(2991);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("still loads when the phone can't keep the file, and reports it", async () => {
    failFakeWritesTo("cache:/wow-walk/2991.walk");
    fetchMock.mockResolvedValueOnce(answer(BODY_2991));
    expect(sameBytes(await loadWalkFile(2991), inflated(2991))).toBe(true);
    expect(reportClientError).toHaveBeenCalledWith(expect.objectContaining({ code: "wow_walk_cache_write_failed" }));
  });
});
