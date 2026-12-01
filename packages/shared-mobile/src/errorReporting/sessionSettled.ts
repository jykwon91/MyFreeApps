import type { ErrorReportingConfig } from "../types/ErrorReportingConfig";

/** Resolves once the stored session has been read, or after `timeoutMs`, whichever is first. Never rejects. */
export function sessionSettled(session: NonNullable<ErrorReportingConfig["session"]>, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    let unsubscribe: () => void = () => undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = (): void => {
      if (timer !== undefined) clearTimeout(timer);
      unsubscribe();
      resolve();
    };
    try {
      if (session.getState().status !== "restoring") return resolve();
      timer = setTimeout(done, timeoutMs);
      unsubscribe = session.subscribe(() => {
        if (session.getState().status !== "restoring") done();
      });
    } catch {
      done();
    }
  });
}
