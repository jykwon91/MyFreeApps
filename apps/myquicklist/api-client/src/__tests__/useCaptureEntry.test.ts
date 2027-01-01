// @vitest-environment jsdom
// renderHook needs a DOM; the package's own code still runs DOM-free in every other test.
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCaptureEntry } from "../hooks/useCaptureEntry";
import type { EntryCreateRequest } from "../types/entry/entry-create-request";
import { entryOf } from "./fixtures/quickListFixtures";

const capture = vi.fn();

vi.mock("../store/entriesApi", () => ({
  useCaptureEntryMutation: () => [capture, { isLoading: false }],
}));

let ids = 0;
function newClientId(): string {
  ids += 1;
  return `client-${ids}`;
}

function answers(...outcomes: boolean[]) {
  for (const ok of outcomes) {
    capture.mockImplementationOnce(() => ({
      unwrap: () => (ok ? Promise.resolve(SAVED) : Promise.reject(new Error("offline"))),
    }));
  }
}

const SAVED = entryOf({ text: "eggs" });

function sent(call: number): EntryCreateRequest {
  return capture.mock.calls[call]![0] as EntryCreateRequest;
}

beforeEach(() => {
  capture.mockReset();
});

describe("useCaptureEntry", () => {
  it("sends the same client_id and capture time again after a failed save", async () => {
    answers(false, true);
    const { result } = renderHook(() => useCaptureEntry(newClientId));
    await act(async () => expect(await result.current.save(" eggs ")).toBeNull());
    await act(async () => expect(await result.current.save("eggs")).toBe(SAVED));
    expect(sent(0).text).toBe("eggs");
    expect(sent(1).client_id).toBe(sent(0).client_id);
    expect(sent(1).captured_at).toBe(sent(0).captured_at);
  });

  it("makes a new capture once one is saved, or when the words change", async () => {
    answers(true, false, true);
    const { result } = renderHook(() => useCaptureEntry(newClientId));
    await act(async () => void (await result.current.save("one")));
    await act(async () => void (await result.current.save("two")));
    await act(async () => void (await result.current.save("two, edited")));
    const ids = [0, 1, 2].map((call) => sent(call).client_id);
    expect(new Set(ids).size).toBe(3);
  });

  it("sends nothing for blank words", async () => {
    const { result } = renderHook(() => useCaptureEntry(newClientId));
    await act(async () => expect(await result.current.save("   ")).toBeNull());
    expect(capture).not.toHaveBeenCalled();
  });

  it("lets a second note go while the first is still sending, each its own capture", async () => {
    let finishFirst = (_entry: unknown) => {};
    capture.mockImplementationOnce(() => ({
      unwrap: () =>
        new Promise((resolve) => {
          finishFirst = resolve;
        }),
    }));
    answers(true);
    const { result } = renderHook(() => useCaptureEntry(newClientId));
    let first: Promise<unknown> = Promise.resolve();
    await act(async () => {
      first = result.current.save("milk");
      await result.current.save("eggs");
    });
    finishFirst(SAVED);
    await act(async () => void (await first));
    expect([sent(0).text, sent(1).text]).toEqual(["milk", "eggs"]);
    expect(sent(1).client_id).not.toBe(sent(0).client_id);
  });

  it("keeps each failed note's capture under its own words", async () => {
    answers(false, false, true, true);
    const { result } = renderHook(() => useCaptureEntry(newClientId));
    await act(async () => void (await result.current.save("milk")));
    await act(async () => void (await result.current.save("eggs")));
    await act(async () => void (await result.current.save("milk")));
    await act(async () => void (await result.current.save("eggs")));
    expect(sent(2).client_id).toBe(sent(0).client_id);
    expect(sent(3).client_id).toBe(sent(1).client_id);
  });
});
