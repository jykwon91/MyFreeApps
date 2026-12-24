import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { checkWalkFile, GZIP_MAGIC, isGzip, walkFileLength } from "../wow/worldMap/walkFile";
import { WalkFileVersionError } from "../wow/worldMap/WalkFileVersionError";

const FILE = new URL("../../../frontend/public/wow-walk/2991.walk", import.meta.url);

function inflated(): Buffer {
  return gunzipSync(readFileSync(FILE));
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return new Uint8Array(bytes).buffer;
}

describe("walk file checks", () => {
  it("spots gzip by its two magic bytes, and nothing shorter or different", () => {
    expect(isGzip(new Uint8Array(readFileSync(FILE)))).toBe(true);
    expect(isGzip(new Uint8Array(inflated()))).toBe(false);
    expect(isGzip(new Uint8Array([GZIP_MAGIC[0]]))).toBe(false);
    expect(isGzip(new Uint8Array([]))).toBe(false);
  });

  it("accepts a real inflated walk file, whose length is exactly what its header counts", () => {
    const bytes = inflated();
    const buffer = toArrayBuffer(bytes);
    expect(walkFileLength(new DataView(buffer))).toBe(bytes.length);
    expect(() => checkWalkFile(buffer)).not.toThrow();
  });

  it("refuses a file that is cut short, has bytes added, has the wrong tag or is too short to read", () => {
    const bytes = inflated();
    expect(() => checkWalkFile(toArrayBuffer(bytes.subarray(0, bytes.length - 1)))).toThrow("cut short or damaged");
    expect(() => checkWalkFile(toArrayBuffer(Buffer.concat([bytes, Buffer.from([0])])))).toThrow("cut short or damaged");
    const wrongTag = Buffer.from(bytes);
    wrongTag[0] = 0x58;
    expect(() => checkWalkFile(toArrayBuffer(wrongTag))).toThrow("not a walk file");
    expect(() => checkWalkFile(new ArrayBuffer(10))).toThrow("too short");
  });

  it("refuses the file of another map when told which map it must be", () => {
    const buffer = toArrayBuffer(inflated());
    expect(() => checkWalkFile(buffer, 2991)).not.toThrow();
    expect(() => checkWalkFile(buffer, 2997)).toThrow("another map");
  });

  it("refuses a file of a layout this app can't decode, so a kept old one is fetched again", () => {
    const old = Buffer.from(inflated());
    old.writeUInt16LE(2, 4);
    expect(() => checkWalkFile(toArrayBuffer(old))).toThrow("layout");
    expect(() => checkWalkFile(toArrayBuffer(old))).toThrow(WalkFileVersionError);
  });
});
