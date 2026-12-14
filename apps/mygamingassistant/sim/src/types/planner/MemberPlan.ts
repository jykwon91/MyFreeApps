import type { EquippedEffect } from '../../EquippedEffect';
import type { Role } from './Role';
import type { SlotResult } from './SlotResult';
import type { Unsimulatable } from './Unsimulatable';

export type MemberPlan =
  | {
      readonly ok: true;
      readonly slug: string;
      readonly presetId: string;
      readonly role: Role;
      /** Left out of every number for this member: worn effects, and rotation abilities the engine only partly does. */
      readonly notCounted: { readonly worn: readonly EquippedEffect[]; readonly abilities: readonly Unsimulatable[] };
      readonly slots: readonly SlotResult[];
    }
  | { readonly ok: false; readonly slug: string; readonly reasons: readonly string[] };
