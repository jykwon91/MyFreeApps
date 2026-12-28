type RejectionListener = (reason: unknown, promise: Promise<unknown>) => void;

/**
 * Runs `run` and resolves with the reason of the unhandled rejection it causes.
 * RTK Query re-throws an error from `onQueryStarted` as an unhandled rejection
 * (it has no caller to hand it to), which the test runner would report as a
 * failure of the whole run; while waiting for it, only this listener hears it.
 * The runner's own listeners are back once it arrives, or `run` throws.
 */
export async function captureUnhandledRejection(run: () => Promise<void>): Promise<unknown> {
  const others = process.listeners("unhandledRejection") as RejectionListener[];
  process.removeAllListeners("unhandledRejection");
  let heard: (reason: unknown) => void = () => undefined;
  const reason = new Promise<unknown>((resolve) => {
    heard = resolve;
  });
  process.once("unhandledRejection", (rejection: unknown) => heard(rejection));
  try {
    await run();
    return await reason;
  } finally {
    process.removeAllListeners("unhandledRejection");
    for (const listener of others) process.on("unhandledRejection", listener);
  }
}
