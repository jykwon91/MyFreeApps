// This package sees no platform's globals, so the DOM and Node can't leak in. Timers
// are the exception: web and React Native both have them, and so do fetch and AbortController.
// This file loads only when the package checks itself.
declare function setTimeout(handler: () => void, delayMs?: number): unknown;
declare function clearTimeout(handle: unknown): void;

interface AbortSignal {
  readonly aborted: boolean;
}
declare class AbortController {
  readonly signal: AbortSignal;
  abort(): void;
}
declare function fetch(
  url: string,
  init?: { credentials?: "omit"; signal?: AbortSignal },
): Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
