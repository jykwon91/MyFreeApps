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

  it("takes nothing when the rows could not be read, however old the files are", () => {
    expect(orphanedPhotoNames([{ name: "a.jpg", modifiedAt: 0 }], null, NOW)).toEqual([]);
  });

  it("keeps a file a day old and takes one a week old", () => {
    const day = 24 * 60 * 60 * 1000;
    expect(orphanedPhotoNames([{ name: "a.jpg", modifiedAt: NOW - day }], [], NOW)).toEqual([]);
    expect(orphanedPhotoNames([{ name: "b.jpg", modifiedAt: NOW - 7 * day }], [], NOW)).toEqual(["b.jpg"]);
  });

  it("keeps a file younger than the age, one whose age is unknown, and takes one exactly that old", () => {
    const entries = [
      { name: "young.jpg", modifiedAt: NOW - PHOTO_SWEEP_MIN_AGE_MS + 1 },
      { name: "unknown.jpg", modifiedAt: null },
      { name: "edge.jpg", modifiedAt: NOW - PHOTO_SWEEP_MIN_AGE_MS },
    ];
    expect(orphanedPhotoNames(entries, [], NOW)).toEqual(["edge.jpg"]);
  });
});
