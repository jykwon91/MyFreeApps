/** Just enough of expo-file-system for files of bytes, kept in memory (the shared fake holds text only). */
const bytesOf = new Map<string, Uint8Array>();
const failWrites = new Set<string>();

export function resetFakeByteFiles(): void {
  bytesOf.clear();
  failWrites.clear();
}

/** Makes a write to this path fail, as a full disk does. */
export function failFakeWritesTo(uri: string): void {
  failWrites.add(uri);
}

export function fakeByteFile(uri: string): Uint8Array | undefined {
  return bytesOf.get(uri);
}

export function putFakeByteFile(uri: string, bytes: Uint8Array): void {
  bytesOf.set(uri, bytes);
}

export function fakeByteFileUris(): string[] {
  return [...bytesOf.keys()];
}

export const Paths = { document: "doc:", cache: "cache:" };

function joined(parent: string | Directory, name?: string): string {
  const base = typeof parent === "string" ? parent : parent.uri;
  return name === undefined ? base : `${base}/${name}`;
}

const decoder = new TextDecoder();
const encoder = new TextEncoder();

export class File {
  uri: string;
  constructor(parent: string | Directory, name?: string) {
    this.uri = joined(parent, name);
  }
  get exists(): boolean {
    return bytesOf.has(this.uri);
  }
  textSync(): string {
    const bytes = bytesOf.get(this.uri);
    if (!bytes) throw new Error(`no such file: ${this.uri}`);
    return decoder.decode(bytes);
  }
  async bytes(): Promise<Uint8Array> {
    await Promise.resolve();
    const bytes = bytesOf.get(this.uri);
    if (!bytes) throw new Error(`no such file: ${this.uri}`);
    return bytes;
  }
  async write(content: string | Uint8Array): Promise<void> {
    await Promise.resolve();
    if (failWrites.has(this.uri)) throw new Error(`disk full: ${this.uri}`);
    bytesOf.set(this.uri, typeof content === "string" ? encoder.encode(content) : content);
  }
  delete(): void {
    if (!bytesOf.delete(this.uri)) throw new Error(`no such file: ${this.uri}`);
  }
}

export class Directory {
  uri: string;
  constructor(parent: string | Directory, name?: string) {
    this.uri = joined(parent, name);
  }
  create(): void {}
}
