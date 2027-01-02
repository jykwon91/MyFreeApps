import { memoryOutboxRows, memoryOutboxStore } from "@platform/core/__tests__/support/memoryOutboxStore";
import { referencedPhotoUris } from "../src/utils/referencedPhotoUris";

describe("referencedPhotoUris", () => {
  it("lists the files the rows keep", async () => {
    const store = memoryOutboxStore(memoryOutboxRows());
    await store.add({
      client_id: "p1", account_id: "a@example.com", kind: "photo", payload: {}, file_uri: "file:///docs/p1.jpg", depends_on: null,
      attempts: 0, next_attempt_at: 0, status: "queued", captured_at: "2026-01-01T00:00:00Z",
    });
    expect(await referencedPhotoUris(store)).toEqual(["file:///docs/p1.jpg"]);
  });

  it("is null, not an empty list, when the rows can't be read, so nothing is taken as unused", async () => {
    const store = { ...memoryOutboxStore(memoryOutboxRows()), fileUris: () => Promise.reject(new Error("database is locked")) };
    expect(await referencedPhotoUris(store)).toBeNull();
  });
});
