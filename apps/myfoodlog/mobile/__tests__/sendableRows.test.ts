import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import { sendableRows } from "../src/utils/sendableRows";

function row(id: number, status: OutboxRow["status"], dependsOn: number | null): OutboxRow {
  return { id, client_id: `c${id}`, account_id: "a", kind: "visit", payload: {}, file_uri: null, depends_on: dependsOn, attempts: 0, next_attempt_at: 0, status, captured_at: "2026-01-01T00:00:00Z", created_at: "2026-01-01T00:00:00Z" };
}

describe("sendableRows", () => {
  it("keeps queued rows whose parent is queued or gone", () => {
    const rows = [row(1, OUTBOX_STATUS.QUEUED, null), row(2, OUTBOX_STATUS.QUEUED, 1), row(3, OUTBOX_STATUS.QUEUED, 99)];
    expect(sendableRows(rows).map((r) => r.id)).toEqual([1, 2, 3]);
  });

  it("holds back the children of a refused row, and theirs in turn", () => {
    const rows = [row(1, OUTBOX_STATUS.FAILED, null), row(2, OUTBOX_STATUS.QUEUED, 1), row(3, OUTBOX_STATUS.QUEUED, 2), row(4, OUTBOX_STATUS.QUEUED, null)];
    expect(sendableRows(rows).map((r) => r.id)).toEqual([4]);
  });

  it("drops rows that are not queued", () => {
    expect(sendableRows([row(1, OUTBOX_STATUS.FAILED, null)])).toEqual([]);
  });
});
