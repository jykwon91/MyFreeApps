import type { Person } from "@myjobhunter/api-client/types/person/person";

/** What the person dialog is open for: a new person, or one being edited. */
export type PersonDialogTarget = { mode: "add" } | { mode: "edit"; person: Person };
