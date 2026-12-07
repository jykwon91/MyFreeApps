/** A saved list of ticked string ids, as a screen uses it. Each change returns the way to take it back. */
export interface Checklist {
  checked: ReadonlySet<string>;
  toggle: (id: string) => () => void;
  setMany: (ids: readonly string[], value: boolean) => () => void;
  clear: () => () => void;
}
