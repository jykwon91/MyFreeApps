import { ENQUEUE_RESULT, OUTBOX_LIMIT } from "@myfoodlog/api-client/constants/outbox";
import { DISH, NEW_PLACE, submission } from "@myfoodlog/api-client/__tests__/fixtures/foodLogFixtures";
import type { VisitSubmission } from "@myfoodlog/api-client/types/outbox/visit-submission";
import { memoryOutboxRows, memoryOutboxStore, type MemoryOutboxRows } from "@platform/core/__tests__/support/memoryOutboxStore";
import type { OutboxStore } from "@platform/core/types/outbox/outbox-store";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act } from "@testing-library/react-native";
import { useEffect } from "react";
import { View } from "react-native";
import { useOutbox } from "../src/features/outbox/useOutbox";
import type { Outbox } from "../src/types/Outbox";
import { renderScreen, resetScreenStore } from "./support/renderScreen";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("../src/lib/session", () => jest.requireActual("./support/mockSession").MOCK_SESSION);

let outbox: Outbox;
let data: MemoryOutboxRows;

function Probe() {
  const current = useOutbox();
  useEffect(() => {
    outbox = current;
  }, [current]);
  return <View />;
}

/** A second visit at the same place, as the place step builds it for a place still waiting on the phone. */
function secondVisit(): VisitSubmission {
  return submission({ visit: { ...submission().visit, client_id: "visit-2" }, dishes: [{ ...DISH, client_id: "dish-3" }], photos: [] });
}

async function mount(store: OutboxStore): Promise<void> {
  // Nothing is sent: the visits stay as Save leaves them.
  serve({});
  await renderScreen(<Probe />, store);
}

afterEach(() => {
  resetScreenStore();
  jest.clearAllMocks();
});

describe("saving a second visit at a place that is still waiting to be sent", () => {
  it("keeps the one place row, and the new visit waits for it", async () => {
    data = memoryOutboxRows();
    await mount(memoryOutboxStore(data));
    await act(async () => void (await outbox.enqueueVisit(submission({ photos: [] }))));
    const placeId = data.rows.get(NEW_PLACE.client_id)?.id;

    await act(async () => void (await outbox.enqueueVisit(secondVisit())));

    expect([...data.rows.keys()].filter((id) => id === NEW_PLACE.client_id)).toHaveLength(1);
    expect(data.writes.filter((write) => write === `add ${NEW_PLACE.client_id}`)).toHaveLength(1);
    expect(data.rows.get("visit-2")?.depends_on).toBe(placeId);
  });

  it("counts only the rows it adds toward the limit: with room for the visit and its dish, not the place again, it still saves", async () => {
    data = memoryOutboxRows();
    const store = memoryOutboxStore(data);
    await mount(store);
    await act(async () => void (await outbox.enqueueVisit(submission({ photos: [] }))));
    // Fill the rest, leaving exactly the two rows the second visit adds.
    for (let index = data.rows.size; index < OUTBOX_LIMIT - 2; index += 1) {
      await store.add({ ...[...data.rows.values()][0], client_id: `filler-${index}`, kind: "unknown", id: undefined } as never);
    }
    let result: unknown = null;

    await act(async () => {
      result = await outbox.enqueueVisit(secondVisit());
    });

    expect(result).toBe(ENQUEUE_RESULT.QUEUED);
  });

  it("when a later row fails to store, takes back only the rows this save added: the first visit's place and rows stay", async () => {
    data = memoryOutboxRows();
    const real = memoryOutboxStore(data);
    let failDish3 = false;
    const store: OutboxStore = {
      ...real,
      add: async (row) => {
        if (failDish3 && row.client_id === "dish-3") throw new Error("disk full");
        return real.add(row);
      },
    };
    await mount(store);
    await act(async () => void (await outbox.enqueueVisit(submission({ photos: [] }))));
    const first = [...data.rows.keys()];
    failDish3 = true;

    let thrown: unknown = null;
    await act(async () => {
      thrown = await outbox.enqueueVisit(secondVisit()).catch((error: unknown) => error);
    });

    expect(thrown).toBeInstanceOf(Error);
    expect([...data.rows.keys()]).toEqual(first);
    expect(first).toContain(NEW_PLACE.client_id);
  });
});
