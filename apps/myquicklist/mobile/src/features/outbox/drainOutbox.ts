import { OUTBOX_STATE, SEND_OUTCOME } from "@myquicklist/api-client/constants/outbox";
import type { OutboxEntry } from "@myquicklist/api-client/types/outbox/outbox-entry";
import type { SendOutcome } from "@myquicklist/api-client/types/outbox/send-outcome";
import { backoffDelay } from "@myquicklist/api-client/utils/backoffDelay";
import { DRAIN_STEP } from "../../constants/drainStep";
import type { DrainOptions } from "../../types/DrainOptions";
import type { DrainStep } from "../../types/DrainStep";
import type { OutboxDrainer } from "../../types/OutboxDrainer";
import type { OutboxDrainerDeps } from "../../types/OutboxDrainerDeps";

/**
 * The outbox's sender. It sends the signed-in account's notes one at a time, oldest first, each with its own
 * client_id every time, so the server keeps one note however often one arrives: a send that got through but whose
 * answer was lost, or one cut off by the app closing, is just sent again. Strictly in order: while the oldest waits
 * out its backoff, the rest wait behind it (they would meet the same trouble), and it wakes itself when that's over.
 *
 * When the network comes back, the oldest note goes at once, whatever wait it had: those waits were for the network.
 *
 * Got through: the row goes. No answer, a server error, 408 or 429: the note waits 2 s, doubling to 5 min, jittered,
 * and at least as long as a Retry-After. 401: it stops, note kept, until resume (the next sign-in). Any other refusal:
 * the note is marked failed and never sent again unless the owner asks. Only one run at a time: a drain asked for
 * while one runs is folded into it. It sends nothing while the phone says it's offline, or for another account.
 */
export function createOutboxDrainer(deps: OutboxDrainerDeps): OutboxDrainer {
  let running: Promise<void> | null = null;
  let isAskedAgain = false;
  let isPaused = false;
  let isStopped = false;
  let sending: string | null = null;
  // The network just came back: the waits it ran up while it was gone are over.
  let isBackoffWaived = false;
  let wake: ReturnType<typeof setTimeout> | null = null;

  function clearWake(): void {
    if (wake !== null) clearTimeout(wake);
    wake = null;
  }

  function canSend(): boolean {
    return !isPaused && !isStopped && deps.isOnline();
  }

  /** The account's oldest note still to send: a refused one is left for the owner, a held one for its Undo. */
  async function nextQueued(accountId: string): Promise<OutboxEntry | undefined> {
    const entries = await deps.store.list(accountId);
    return entries.find((entry) => entry.state === OUTBOX_STATE.QUEUED && !deps.isHeld(entry.client_id));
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
        await deps.store.remove(entry.client_id);
        deps.onSent(outcome.entry);
        return DRAIN_STEP.NEXT;
      case SEND_OUTCOME.RETRY: {
        const attempts = entry.attempts + 1;
        const nextAt = deps.now() + backoffDelay(attempts, deps.random(), outcome.retryAfterMs);
        await deps.store.update(entry.client_id, { attempts, next_at: nextAt });
        return DRAIN_STEP.WAIT;
      }
      case SEND_OUTCOME.PAUSE:
        isPaused = true;
        return DRAIN_STEP.WAIT;
      case SEND_OUTCOME.POISON:
        await deps.store.update(entry.client_id, { state: OUTBOX_STATE.FAILED });
        return DRAIN_STEP.NEXT;
    }
  }

  // One note: read, send, settle, under the lock, so nothing changes the row while it's on its way.
  function sendOne(): Promise<DrainStep> {
    return deps.exclusive(async (): Promise<DrainStep> => {
      const accountId = deps.accountId();
      if (!canSend() || accountId === null) return DRAIN_STEP.WAIT;
      const entry = await nextQueued(accountId);
      if (entry === undefined || (entry.next_at > deps.now() && !isBackoffWaived)) return DRAIN_STEP.WAIT;
      isBackoffWaived = false;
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

  // Sets a wake-up for when the oldest note's backoff is over.
  async function scheduleWake(): Promise<void> {
    clearWake();
    const accountId = deps.accountId();
    if (isPaused || isStopped || accountId === null) return;
    const entry = await nextQueued(accountId);
    if (entry === undefined || entry.next_at <= deps.now()) return;
    wake = setTimeout(() => void drain(), entry.next_at - deps.now());
  }

  async function run(): Promise<void> {
    try {
      do {
        isAskedAgain = false;
        while ((await sendOne()) === DRAIN_STEP.NEXT);
      } while (isAskedAgain && canSend());
      await scheduleWake();
    } finally {
      running = null;
      deps.onChange();
    }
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
