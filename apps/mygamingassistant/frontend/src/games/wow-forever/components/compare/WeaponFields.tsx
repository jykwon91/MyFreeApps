import { useState } from "react";
import NumberField from "@/games/wow-forever/components/shared/NumberField";
import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { draftAfterOutsideChange, toWeaponDraft, weaponFromDraft } from "@mygamingassistant/api-client/wow/lib/compare/weaponDraft";
import { weaponDps } from "@mygamingassistant/api-client/wow/scoring/weaponDps";
import type { WeaponDraft } from "@mygamingassistant/api-client/wow/types/compare/weaponDraft";
import type { WeaponStats } from "@mygamingassistant/api-client/wow/types/compareItem";

interface WeaponFieldsProps {
  weapon: WeaponStats | null;
  onChange: (weapon: WeaponStats | null) => void;
}

/** Damage range + speed. The item only gets weapon DPS once all three are valid. */
export default function WeaponFields({ weapon, onChange }: WeaponFieldsProps) {
  const [draft, setDraft] = useState<WeaponDraft>(() => toWeaponDraft(weapon));
  const [lastWeapon, setLastWeapon] = useState(weapon);
  if (weapon !== lastWeapon) {
    setLastWeapon(weapon);
    setDraft(draftAfterOutsideChange(weapon, draft));
  }

  function update(patch: Partial<WeaponDraft>) {
    const next = { ...draft, ...patch };
    setDraft(next);
    onChange(weaponFromDraft(next));
  }

  return (
    <div className="space-y-1">
      <div className="grid grid-cols-3 gap-2">
        <NumberField label={COMPARE_COPY.minDamageLabel} value={draft.minDamage} onChange={(v) => update({ minDamage: v })} min={0} />
        <NumberField label={COMPARE_COPY.maxDamageLabel} value={draft.maxDamage} onChange={(v) => update({ maxDamage: v })} min={0} />
        <NumberField label={COMPARE_COPY.speedLabel} value={draft.speed} step={0.01} onChange={(v) => update({ speed: v })} min={0} />
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {weapon ? COMPARE_COPY.weaponDps(weaponDps(weapon)) : COMPARE_COPY.weaponNeedsNumbers}
      </p>
    </div>
  );
}
