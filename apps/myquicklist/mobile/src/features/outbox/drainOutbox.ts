import { OUTBOX_FAILURES_BEFORE_CAP, OUTBOX_FIRST_BACKOFF_MS, OUTBOX_STATE, SEND_OUTCOME } from "@myquicklist/api-client/constants/outbox";
import type { OutboxEntry } from "@myquicklist/api-client/types/outbox/outbox-entry";
import type { SendOutcome } from "@myquicklist/api-client/types/outbox/send-outcome";
import { backoffDelay } from "@myquicklist/api-client/utils/backoffDelay";
import { outboxWaitMs } from "@myquicklist/api-client/utils/outboxWaitMs";
import { DRAIN_STEP } from "../../constants/drainStep";
import type { DrainOptions } from "../../types/DrainOptions";
import type { DrainStep } from "../../types/DrainStep";
import type { OutboxDrainer } from "../../types/OutboxDrainer";
import type { OutboxDrainerDeps } from "../../types/OutboxDrainerDeps";

/**
 * The outbox's sender. It sends the signed-in account's notes one at a time, oldest first, each with its own
 * client_id every time, so the server keeps one note however often one arrives: a send that got through but whose
 * answer was lost, or one cut off by the app closing, is just sent again. Each note waits out its own backoff, and
 * the ones behind it go on meanwhile (the server orders notes by when they were jotted, not when they arrived);
 * a wake-up is set for the soonest wait to end.
 *
 * Got through: the row goes. No answer, a server error, 408 or 429: the note waits 2 s, doubling to 5 min, jittered,
 * and at least as long as a Retry-After (up to an hour); after 8 failures of one note in one run of the app it waits
 * the full 5 min every time. 401: it stops, notes kept, until resume. Any other refusal: the note is marked failed
 * and never sent again unless the owner asks. When the network comes back, every note goes once at once, whatever
 * its wait. Only one run at a time: a drain asked for while one runs is folded into it. It sends nothing while the
 * phone says it's offline, or for another account.
 */
export function createOutboxDrainer(deps: OutboxDrainerDeps): OutboxDrainer {
  let running: Promise<void> | null = null;
  let isAskedAgain = false;
  let isPaused = false;
  let isStopped = false;
  let sending: string | null = null;
  // The network just came back: the next pass sends every note once, whatever its wait.
  let isBackoffWaived = false;
  // Whether this pass is that one.
  let isPassWaived = false;
  // Notes sent in this pass: none goes twice in one.
  const tried = new Set<string>();
  // Failed sends of each note in this run of the app.
  const failures = new Map<string, number>();
  let wake: ReturnType<typeof setTimeout> | null = null;

  function clearWake(): void {
    if (wake !== null) clearTimeout(wake);
    wake = null;
  }

  function canSend(): boolean {
    return !isPaused && !isStopped && deps.isOnline();
  }

  // Queued, not held for its delete's Undo: a refused note is left for the owner.
  async function sendable(accountId: string): Promise<OutboxEntry[]> {
    const entries = await deps.store.list(accountId);
    return entries.filter((entry) => entry.state === OUTBOX_STATE.QUEUED && !deps.isHeld(entry.client_id));
  }

  function isDue(entry: OutboxEntry): boolean {
    if (tried.has(entry.client_id)) return false;
    return isPassWaived || outboxWaitMs(entry.next_at, deps.now()) === 0;
  }

  // A send that threw instead of answering is one that didn't get through.
  async function sendSafely(entry: OutboxEntry): Promise<SendOutcome> {
    try {
      return await deps.send(entry);
    } catch {
      return { kind: SEND_OUTCOME.RETRY, retryAfterMs: null };
    }
  }

  async function settle(entry: OutboxEntry, outcome: SendOutcome): Promise<DrainStep> {
    switch (outcome.kind) {
      case SEND_OUTCOME.SENT:
        failures.delete(entry.client_id);
        await deps.store.remove(entry.client_id);
        deps.onSent(outcome.entry);
        return DRAIN_STEP.NEXT;
      case SEND_OUTCOME.RETRY: {
        const failed = (failures.get(entry.client_id) ?? 0) + 1;
        failures.set(entry.client_id, failed);
        const steps = failed >= OUTBOX_FAILURES_BEFORE_CAP ? Number.POSITIVE_INFINITY : failed;
        const nextAt = deps.now() + backoffDelay(steps, deps.random(), outcome.retryAfterMs);
        await deps.store.update(entry.client_id, { attempts: entry.attempts + 1, next_at: nextAt });
        return DRAIN_STEP.NEXT;
      }
      case SEND_OUTCOME.PAUSE:
        isPaused = true;
        return DRAIN_STEP.WAIT;
      case SEND_OUTCOME.POISON:
        failures.delete(entry.client_id);
        await deps.store.update(entry.client_id, { state: OUTBOX_STATE.FAILED });
        return DRAIN_STEP.NEXT;
    }
  }

  // One note: read, send, settle, under the lock, so nothing changes the row while it's on its way.
  function sendOne(): Promise<DrainStep> {
    return deps.exclusive(async (): Promise<DrainStep> => {
      const accountId = deps.accountId();
      if (!canSend() || accountId === null) return DRAIN_STEP.WAIT;
      const entry = (await sendable(accountId)).find(isDue);
      if (entry === undefined) return DRAIN_STEP.WAIT;
      tried.add(entry.client_id);
      sending = entry.client_id;
      deps.onChange();
      try {
        const outcome = await sendSafely(entry);
        // Signed out, or into another account, while it was on its way: what becomes of the row is no longer this run's call.
        if (deps.accountId() !== accountId) return DRAIN_STEP.WAIT;
        return await settle(entry, outcome);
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
    const waits = (await sendable(accountId)).map((entry) => outboxWaitMs(entry.next_at, deps.now()));
    if (waits.length === 0) return;
    // Never 0: a note due now that this pass didn't send waits for the next trigger (it was offline, or held).
    const soonest = Math.min(...waits);
    if (soonest === 0) return;
    wake = setTimeout(() => void drain(), soonest);
  }

  // The store failed mid-run: whatever was sent is safe (the server dedupes), so just come back shortly.
  function retrySoon(error: unknown): void {
    deps.onStoreError(error);
    clearWake();
    if (!isStopped) wake = setTimeout(() => void drain(), OUTBOX_FIRST_BACKOFF_MS);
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
