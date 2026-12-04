// This package sees no platform's globals, so the DOM and React Native can't leak in.
// Only what both the website and the phone app (Hermes plus Expo's runtime) have is declared,
// and only as much of it as is used here. This file loads only when the package checks itself;
// each consumer's own types apply there.
declare function setTimeout(handler: (value?: unknown) => void, delayMs?: number): number;
declare function clearTimeout(handle: number | undefined): void;
declare function setInterval(handler: (value?: unknown) => void, delayMs?: number): number;
declare function clearInterval(handle: number | undefined): void;

declare const console: { warn(...data: unknown[]): void };

declare function atob(data: string): string;

declare class TextEncoder {
  encode(input: string): Uint8Array;
}
declare class TextDecoder {
  decode(input: Uint8Array): string;
}

declare class URLSearchParams {
  constructor(init?: string | Record<string, string> | [string, string][] | URLSearchParams);
  append(name: string, value: string): void;
  delete(name: string): void;
  get(name: string): string | null;
  getAll(name: string): string[];
  has(name: string): boolean;
  set(name: string, value: string): void;
  forEach(callback: (value: string, key: string) => void): void;
  entries(): IterableIterator<[string, string]>;
  keys(): IterableIterator<string>;
  [Symbol.iterator](): IterableIterator<[string, string]>;
  toString(): string;
}
declare class URL {
  constructor(url: string, base?: string);
  readonly searchParams: URLSearchParams;
}

interface AbortSignal {
  readonly aborted: boolean;
  addEventListener(type: "abort", listener: () => void, options?: { once?: boolean }): void;
  removeEventListener(type: "abort", listener: () => void): void;
}
declare class AbortController {
  readonly signal: AbortSignal;
  abort(): void;
}

// A picture to upload: each app hands over its own kind of file.
interface Blob {
  readonly size: number;
  readonly type: string;
}
interface File extends Blob {
  readonly name: string;
}
declare class FormData {
  append(name: string, value: string | Blob): void;
}
