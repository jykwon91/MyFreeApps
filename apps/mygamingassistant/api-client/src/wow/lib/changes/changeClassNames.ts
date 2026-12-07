import { findClass, type WowClassId } from "../../data/classes";

/** A row's classes as names, comma-separated; empty when the row isn't class-specific. */
export function changeClassNames(classes: readonly WowClassId[]): string {
  return classes.map((id) => findClass(id)?.name ?? id).join(", ");
}
