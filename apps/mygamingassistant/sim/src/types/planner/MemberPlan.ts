import type { MemberNotCounted } from './MemberNotCounted';
import type { Role } from './Role';
import type { SlotResult } from './SlotResult';

export type MemberPlan =
  | {
      readonly ok: true;
      readonly slug: string;
      readonly presetId: string;
      readonly role: Role;
      readonly notCounted: MemberNotCounted;
      readonly slots: readonly SlotResult[];
    }
  | { readonly ok: false; readonly slug: string; readonly reasons: readonly string[] };
