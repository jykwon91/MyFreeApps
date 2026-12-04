/** Just enough of expo-file-system, kept in memory. */
const files = new Set<string>();
const contents = new Map<string, string>();
const downloads: string[] = [];
const sizes = new Map<string, number>();

export function resetFakeFiles(paths: string[] = []): void {
  files.clear();
  contents.clear();
  sizes.clear();
  downloads.length = 0;
  paths.forEach((path) => files.add(path));
}

export function setFakeFileSize(uri: string, bytes: number): void {
  sizes.set(uri, bytes);
}

export function fakeDownloads(): string[] {
  return [...downloads];
}

export function fakeFiles(): string[] {
  return [...files];
}

function forget(uri: string): void {
  files.delete(uri);
  contents.delete(uri);
  sizes.delete(uri);
}

export const Paths = { document: "doc:", cache: "cache:" };

function joined(parent: string | Directory, name?: string): string {
  const base = typeof parent === "string" ? parent : parent.uri;
  return name === undefined ? base : `${base}/${name}`;
}

export class File {
  static async downloadFileAsync(url: string, destination: File): Promise<File> {
    downloads.push(url);
    files.add(destination.uri);
    return destination;
  }

  uri: string;
  constructor(parent: string | Directory, name?: string) {
    this.uri = joined(parent, name);
  }
  get name(): string {
    return this.uri.split("/").pop() ?? "";
  }
  get exists(): boolean {
    return files.has(this.uri);
  }
  /** Zero unless a test says otherwise with setFakeFileSize. */
  get size(): number {
    return sizes.get(this.uri) ?? 0;
  }
  /** Like the real one, refuses to replace a file unless told to, and updates `uri` to where the file went. */
  moveSync(destination: File, options?: { overwrite?: boolean }): void {
    if (!files.has(this.uri)) throw new Error(`no such file: ${this.uri}`);
    if (destination.exists && !options?.overwrite) throw new Error(`destination already exists: ${destination.uri}`);
    const size = sizes.get(this.uri);
    const text = contents.get(this.uri);
    forget(this.uri);
    forget(destination.uri);
    files.add(destination.uri);
    if (size !== undefined) sizes.set(destination.uri, size);
    if (text !== undefined) contents.set(destination.uri, text);
    this.uri = destination.uri;
  }
  /** Nothing has moved until the promise settles, as with the real one: see write. */
  async move(destination: File, options?: { overwrite?: boolean }): Promise<void> {
    await Promise.resolve();
    this.moveSync(destination, options);
  }
  create(): void {
    files.add(this.uri);
  }
  writeSync(text: string): void {
    files.add(this.uri);
    contents.set(this.uri, text);
  }
  /**
   * Like the real one, nothing is written until the promise settles, and a failure rejects it instead of
   * throwing. A caller that doesn't await it fails its test.
   */
  async write(text: string): Promise<void> {
    await Promise.resolve();
    this.writeSync(text);
  }
  textSync(): string {
    if (!files.has(this.uri)) throw new Error(`no such file: ${this.uri}`);
    return contents.get(this.uri) ?? "";
  }
  /** Throws on a missing file, like the real one. */
  delete(): void {
    if (!files.has(this.uri)) throw new Error(`no such file: ${this.uri}`);
    forget(this.uri);
  }
}

export class Directory {
  uri: string;
  constructor(parent: string | Directory, name?: string) {
    this.uri = joined(parent, name);
  }
  create(): void {}
  get exists(): boolean {
    return [...files].some((path) => path.startsWith(`${this.uri}/`));
  }
  list(): File[] {
    return [...files].filter((path) => path.startsWith(`${this.uri}/`)).map((path) => new File(path));
  }
  delete(): void {
    [...files].filter((path) => path.startsWith(`${this.uri}/`)).forEach(forget);
  }
}
