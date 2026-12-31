import { PHOTO_SWEEP_MIN_AGE_MS } from "../src/constants/photos";
import { orphanedPhotoNames } from "../src/utils/orphanedPhotoNames";

const NOW = 1_800_000_000_000;
const OLD = NOW - PHOTO_SWEEP_MIN_AGE_MS - 1;

describe("orphanedPhotoNames", () => {
  it("takes an old file no row refers to", () => {
    expect(orphanedPhotoNames([{ name: "a.jpg", modifiedAt: OLD }], [], NOW)).toEqual(["a.jpg"]);
  });

  it("keeps a file a row refers to, whichever folder the row saved it under", () => {
    expect(orphanedPhotoNames([{ name: "a.jpg", modifiedAt: OLD }], ["file:///old/container/food-log-photos/a.jpg"], NOW)).toEqual([]);
  });

  it("keeps a file younger than a day, one whose age is unknown, and takes one exactly a day old", () => {
    const entries = [
      { name: "young.jpg", modifiedAt: NOW - PHOTO_SWEEP_MIN_AGE_MS + 1 },
      { name: "unknown.jpg", modifiedAt: null },
      { name: "edge.jpg", modifiedAt: NOW - PHOTO_SWEEP_MIN_AGE_MS },
    ];
    expect(orphanedPhotoNames(entries, [], NOW)).toEqual(["edge.jpg"]);
  });
});
