import type { SignedLeaseAttachment } from "@mybookkeeper/api-client/types/lease/signed-lease-attachment";

/** Every file that can be sent starts picked, so confirming without touching anything sends what a plain email always sent. */
export function initialEmailSelection(files: readonly SignedLeaseAttachment[]): ReadonlySet<string> {
  return new Set(files.filter((file) => file.is_available).map((file) => file.id));
}

export function toggledSelection(selected: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(selected);
  if (!next.delete(id)) next.add(id);
  return next;
}

/** The picked files that are still on the lease, in the lease's order. */
export function pickedFileIds(files: readonly SignedLeaseAttachment[], selected: ReadonlySet<string>): string[] {
  return files.filter((file) => selected.has(file.id)).map((file) => file.id);
}
