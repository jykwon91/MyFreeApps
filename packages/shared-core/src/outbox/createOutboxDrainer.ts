import { DRAIN_STEP, OUTBOX_STATUS, SEND_OUTCOME } from "../constants/outbox";
import type { DrainOptions } from "../types/outbox/drain-options";
import type { DrainStep } from "../types/outbox/drain-step";
import type { OutboxDrainer } from "../types/outbox/outbox-drainer";
import type { OutboxDrainerDeps } from "../types/outbox/outbox-drainer-deps";
import type { OutboxRow } from "../types/outbox/outbox-row";
import type { SendOutcome } from "../types/outbox/send-outcome";
import { backoffDelay } from "../utils/backoffDelay";
import { outboxWaitMs } from "../utils/outboxWaitMs";

/**
 * The outbox's sender. It sends the signed-in account's rows one at a time, oldest first, each by the sender for its
 * kind and with its own client_id every time, so the server keeps one thing however often one arrives: a send that
 * got through but whose answer was lost, or one cut off by the app closing, is just sent again. Each row waits out
 * its own backoff, and the ones behind it go on meanwhile; a wake-up is set for the soonest wait to end. So rows can
 * reach the server out of the order they were saved, by design: each is sent with its captured_at, which is what
 * the server orders by. The exception is a row that depends_on another: it is not due while that row is still in
 * the outbox (waiting, backing off or failed), so a photo never goes before the entry it belongs to.
 *
 * Got through: the row goes. No answer, a server error, 408 or 429: the row waits 2 s, doubling to 5 min, jittered,
 * and at least as long as a Retry-After (up to an hour). 401: it stops, rows kept, until resume. Any other refusal:
 * the row is marked failed and never sent again unless the owner asks. When the network comes back, every row goes
 * once at once, whatever its wait. Only one run at a time: a drain asked for while one runs is folded into it. It
 * sends nothing while the phone says it's offline, or for another account. A row of a kind with no sender is left
 * as it is.
 */
export function createOutboxDrainer<S>(deps: OutboxDrainerDeps<S>): OutboxDrainer {
  let running: Promise<void> | null = null;
  let isAskedAgain = false;
  let isPaused = false;
  let isStopped = false;
  let sending: string | null = null;
  // The network just came back: the next pass sends every row once, whatever its wait.
  let isBackoffWaived = false;
  // Whether this pass is that one.
  let isPassWaived = false;
  // Rows sent in this pass: none goes twice in one.
  const tried = new Set<string>();
  // Runs in a row the store failed in, for its own backoff; reported once per streak.
  let storeFailures = 0;
  let wake: ReturnType<typeof setTimeout> | null = null;

  function clearWake(): void {
    if (wake !== null) clearTimeout(wake);
    wake = null;
  }

  function canSend(): boolean {
    return !isPaused && !isStopped && deps.isOnline();
  }

  function hasSender(kind: string): boolean {
    return Object.prototype.hasOwnProperty.call(deps.senders, kind);
  }

  // Queued, not held for its delete's Undo, not behind a row it depends on, and of a kind this build can send: a
  // refused row is left for the owner.
  async function sendable(accountId: string): Promise<OutboxRow[]> {
    const rows = await deps.store.list(accountId);
    const present = new Set(rows.map((row) => row.id));
    return rows.filter(
      (row) =>
        row.status === OUTBOX_STATUS.QUEUED &&
        !deps.isHeld(row.client_id) &&
        hasSender(row.kind) &&
        (row.depends_on === null || !present.has(row.depends_on)),
    );
  }

  function isDue(row: OutboxRow): boolean {
    if (tried.has(row.client_id)) return false;
    return isPassWaived || outboxWaitMs(row.next_attempt_at, deps.now()) === 0;
  }

  // A send that threw instead of answering is one that didn't get through.
  async function sendSafely(row: OutboxRow): Promise<SendOutcome<S>> {
    try {
      return await deps.senders[row.kind](row);
    } catch {
      return { kind: SEND_OUTCOME.RETRY, retryAfterMs: null };
    }
  }

  async function settle(row: OutboxRow, outcome: SendOutcome<S>): Promise<DrainStep> {
    switch (outcome.kind) {
      case SEND_OUTCOME.SENT:
        await deps.store.remove(row.client_id);
        deps.onSent(row, outcome.result);
        return DRAIN_STEP.NEXT;
      case SEND_OUTCOME.RETRY: {
        // The row's own count, kept on the phone, so a relaunch doesn't start its backoff over.
        const attempts = row.attempts + 1;
        const nextAttemptAt = deps.now() + backoffDelay(attempts, deps.random(), outcome.retryAfterMs);
        await deps.store.update(row.client_id, { attempts, next_attempt_at: nextAttemptAt });
        return DRAIN_STEP.NEXT;
      }
      case SEND_OUTCOME.PAUSE:
        isPaused = true;
        return DRAIN_STEP.WAIT;
      case SEND_OUTCOME.POISON:
        await deps.store.update(row.client_id, { status: OUTBOX_STATUS.FAILED });
        return DRAIN_STEP.NEXT;
    }
  }

  // One row: read, send, settle, under the lock, so nothing changes the row while it's on its way.
  function sendOne(): Promise<DrainStep> {
    return deps.exclusive(async (): Promise<DrainStep> => {
      const accountId = deps.accountId();
      if (!canSend() || accountId === null) return DRAIN_STEP.WAIT;
      const row = (await sendable(accountId)).find(isDue);
      if (row === undefined) return DRAIN_STEP.WAIT;
      tried.add(row.client_id);
      sending = row.client_id;
      deps.onChange();
      try {
        const outcome = await sendSafely(row);
        // Signed out, or into another account, while it was on its way: what becomes of the row is no longer this run's call.
        if (deps.accountId() !== accountId) return DRAIN_STEP.WAIT;
        return await settle(row, outcome);
      } finally {
        sending = null;
        deps.onChange();
      }
    });
  }

  // Sets a wake-up for when the soonest wait ends.
  async function scheduleWake(): Promise<void> {
    clearWake();
    const accountId = deps.accountId();
    if (isPaused || isStopped || accountId === null) return;
    const waits = (await sendable(accountId)).map((row) => outboxWaitMs(row.next_attempt_at, deps.now()));
    if (waits.length === 0) return;
    // Never 0: a row due now that this pass didn't send waits for the next trigger (it was offline, or held).
    const soonest = Math.min(...waits);
    if (soonest === 0) return;
    wake = setTimeout(() => void drain(), soonest);
  }

  // The store failed mid-run: whatever was sent is safe (the server dedupes), so come back later, backing off.
  function retrySoon(error: unknown): void {
    storeFailures += 1;
    if (storeFailures === 1) deps.onStoreError(error);
    clearWake();
    if (!isStopped) wake = setTimeout(() => void drain(), backoffDelay(storeFailures, deps.random(), null));
  }

  async function run(): Promise<void> {
    try {
      do {
        isAskedAgain = false;
        isPassWaived = isBackoffWaived;
        isBackoffWaived = false;
        while ((await sendOne()) === DRAIN_STEP.NEXT);
        tried.clear();
        isPassWaived = false;
      } while (isAskedAgain && canSend());
      await scheduleWake();
      storeFailures = 0;
    } catch (error: unknown) {
      retrySoon(error);
      return;
    } finally {
      tried.clear();
      isPassWaived = false;
      running = null;
      deps.onChange();
    }
    // Asked again after the last pass (while setting the wake-up): run again rather than miss it.
    if (isAskedAgain && !isStopped) {
      void drain();
      return;
    }
    // A reconnect that found nothing to send leaves no waiver behind for a later drain.
    isBackoffWaived = false;
  }

  function drain(options?: DrainOptions): Promise<void> {
    if (options?.isReconnect === true) isBackoffWaived = true;
    if (running !== null) {
      isAskedAgain = true;
      return running;
    }
    clearWake();
    running = run();
    deps.onChange();
    return running;
  }

  return {
    drain,
    resume: () => {
      isPaused = false;
    },
    isPaused: () => isPaused,
    isDraining: () => running !== null,
    sendingId: () => sending,
    stop: () => {
      isStopped = true;
      clearWake();
    },
  };
}
