type Listener = () => void;

/**
 * A stand-in XMLHttpRequest for upload tests. It records the arguments of
 * `open` so a test can assert the request was opened asynchronously, and
 * answers `send` with a 200 on the next microtask.
 */
export class FakeXhr {
  static instances: FakeXhr[] = [];

  openArgs: unknown[] = [];
  status = 200;
  responseText = "";
  timeout = 0;
  readonly upload = { addEventListener: (_type: string, _listener: unknown): void => {} };
  private readonly listeners = new Map<string, Listener[]>();

  constructor() {
    FakeXhr.instances.push(this);
  }

  addEventListener(type: string, listener: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  open(...args: unknown[]): void {
    this.openArgs = args;
  }

  setRequestHeader(): void {}

  abort(): void {}

  send(): void {
    queueMicrotask(() => this.listeners.get("load")?.forEach((l) => l()));
  }

  static reset(): void {
    FakeXhr.instances = [];
  }
}
