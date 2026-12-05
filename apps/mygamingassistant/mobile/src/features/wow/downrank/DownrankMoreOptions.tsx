import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";
import { MAX_TALENT_PCT } from "@mygamingassistant/api-client/wow/data/downrank/downrankConfig";
import { DOWNRANK_AMOUNT_WORD, DOWNRANK_PROVENANCE_DETAIL } from "@mygamingassistant/api-client/wow/data/downrank/downrankLabels";
import type { DownrankKind } from "@mygamingassistant/api-client/wow/types/downrank/downrankKind";
import type { DownrankSettings } from "@mygamingassistant/api-client/wow/types/downrank/downrankSettings";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { CollapsibleHeader, SwitchRow, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState } from "react";
import { Keyboard, Text, View } from "react-native";
import NumberField from "../../../components/NumberField";
import { PROVENANCE_BADGE_HIT_SLOP } from "../../../constants/provenance";
import { DOWNRANK_CHEVRON_SIZE, DOWNRANK_MESSAGES } from "../../../constants/wowDownrank";
import { downrankHasOwnOptions } from "../../../utils/downrankHasOwnOptions";
import ProvenanceBadge from "../shared/ProvenanceBadge";

interface DownrankMoreOptionsProps {
  kind: DownrankKind;
  settings: DownrankSettings;
  onChange: (patch: Partial<DownrankSettings>) => void;
}

/** Talents and the below-level-20 penalty, folded away unless something in them is already set. */
export default function DownrankMoreOptions({ kind, settings, onChange }: DownrankMoreOptionsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const hasOwn = downrankHasOwnOptions(settings);
  const [isOpen, setIsOpen] = useState(hasOwn);
  const [hadOwn, setHadOwn] = useState(hasOwn);
  // A link can set one while the screen is up. Putting it back never folds the options away under the player.
  if (hasOwn !== hadOwn) {
    setHadOwn(hasOwn);
    if (hasOwn) setIsOpen(true);
  }
  const Chevron = isOpen ? ChevronUp : ChevronDown;

  function toggle() {
    // A field folding away takes its keyboard with it.
    Keyboard.dismiss();
    setIsOpen((open) => !open);
  }

  return (
    <View style={{ gap: spacing.md, borderTopWidth: 1, borderColor: colors.border }}>
      <CollapsibleHeader
        action={<Chevron color={colors.foreground} size={DOWNRANK_CHEVRON_SIZE} />}
        isOpen={isOpen}
        onToggle={toggle}
        title={DOWNRANK_MESSAGES.moreOptions}
      />
      {isOpen ? (
        <>
          <NumberField
            emptiedAs={0}
            label={DOWNRANK_COPY.talentAmountLabel(DOWNRANK_AMOUNT_WORD[kind])}
            max={MAX_TALENT_PCT}
            min={0}
            onChange={(talentPct) => {
              if (talentPct !== null) onChange({ talentPct });
            }}
            value={settings.talentPct}
          />
          <NumberField
            emptiedAs={0}
            label={DOWNRANK_COPY.talentManaLabel}
            max={MAX_TALENT_PCT}
            min={0}
            onChange={(manaPct) => {
              if (manaPct !== null) onChange({ manaPct });
            }}
            value={settings.manaPct}
          />
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{DOWNRANK_COPY.talentsNote}</Text>
          {/* The gap keeps the tag's touch area off the switch's. */}
          <View style={{ gap: PROVENANCE_BADGE_HIT_SLOP, paddingBottom: PROVENANCE_BADGE_HIT_SLOP }}>
            <SwitchRow
              label={DOWNRANK_COPY.penaltyLabel}
              note={DOWNRANK_COPY.formulaLowLevel}
              onValueChange={(lowLevelPenalty) => onChange({ lowLevelPenalty })}
              value={settings.lowLevelPenalty}
            />
            <ProvenanceBadge detail={DOWNRANK_PROVENANCE_DETAIL.lowLevel} provenance={PROVENANCE.unconfirmed} />
          </View>
        </>
      ) : null}
    </View>
  );
}
