import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { ClassProficiency } from "@mygamingassistant/api-client/wow/types/classProficiency";
import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";
import { armorLabel, dualWieldLabel, weaponsLabel } from "@mygamingassistant/api-client/wow/lib/classes/classRoleLabel";

interface ClassProficienciesSectionProps {
  proficiency: ClassProficiency;
}

/** Armor and weapon proficiencies for a class — from Classic-verified data. */
export default function ClassProficienciesSection({ proficiency }: ClassProficienciesSectionProps) {
  const dualWield = dualWieldLabel(proficiency);

  return (
    <section aria-labelledby="class-proficiencies-heading" className="space-y-2">
      <h2 id="class-proficiencies-heading" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {CLASSES_COPY.proficiencies}
      </h2>
      <div className="rounded-xl border bg-card p-4 space-y-3 text-sm">
        <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
          <span className="font-medium shrink-0">{CLASSES_COPY.armor}</span>
          <span className="text-muted-foreground">{armorLabel(proficiency)}</span>
          <ProvenanceBadge provenance={PROVENANCE.classic} />
        </div>
        <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
          <span className="font-medium shrink-0">{CLASSES_COPY.weapons}</span>
          <span className="text-muted-foreground">{weaponsLabel(proficiency)}</span>
          <ProvenanceBadge provenance={PROVENANCE.classic} />
        </div>
        {proficiency.shield ? (
          <div className="text-muted-foreground">
            {CLASSES_COPY.shield}
          </div>
        ) : null}
        {dualWield ? <div className="text-muted-foreground">{dualWield}</div> : null}
      </div>
    </section>
  );
}
