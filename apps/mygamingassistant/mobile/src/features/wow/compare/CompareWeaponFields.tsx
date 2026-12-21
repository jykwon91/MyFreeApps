import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { draftAfterOutsideChange, toWeaponDraft, weaponFromDraft } from "@mygamingassistant/api-client/wow/lib/compare/weaponDraft";
import { weaponDps } from "@mygamingassistant/api-client/wow/scoring/weaponDps";
import type { WeaponDraft } from "@mygamingassistant/api-client/wow/types/compare/weaponDraft";
import type { WeaponStats } from "@mygamingassistant/api-client/wow/types/compareItem";
import { useLargeText, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import NumberField from "../../../components/NumberField";
import { COMPARE_LIMITS } from "../../../constants/wowCompare";

interface CompareWeaponFieldsProps {
  weapon: WeaponStats | null;
  onChange: (weapon: WeaponStats | null) => void;
}

/** Damage range and speed. The item only gets weapon DPS once all three are valid. */
export default function CompareWeaponFields({ weapon, onChange }: CompareWeaponFieldsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const isLargeText = useLargeText();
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

  // Side by side, unless large text needs the width for each.
  const third = isLargeText ? undefined : { flex: 1 };
  const { damage, speed } = COMPARE_LIMITS;
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: isLargeText ? "column" : "row", gap: spacing.sm }}>
        <View style={third}>
          <NumberField decimals={damage.decimals} label={COMPARE_COPY.minDamageLabel} max={damage.max} min={damage.min} onChange={(minDamage) => update({ minDamage })} value={draft.minDamage} />
        </View>
        <View style={third}>
          <NumberField decimals={damage.decimals} label={COMPARE_COPY.maxDamageLabel} max={damage.max} min={damage.min} onChange={(maxDamage) => update({ maxDamage })} value={draft.maxDamage} />
        </View>
        <View style={third}>
          <NumberField decimals={speed.decimals} label={COMPARE_COPY.speedLabel} max={speed.max} min={speed.min} onChange={(next) => update({ speed: next })} value={draft.speed} />
        </View>
      </View>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{weapon ? COMPARE_COPY.weaponDps(weaponDps(weapon)) : COMPARE_COPY.weaponNeedsNumbers}</Text>
    </View>
  );
}
