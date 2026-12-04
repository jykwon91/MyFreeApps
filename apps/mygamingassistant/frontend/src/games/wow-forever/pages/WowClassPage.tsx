import { useParams } from "react-router-dom";
import ClassChangesLoader from "@/games/wow-forever/components/classes/ClassChangesLoader";
import ClassNavLinks from "@/games/wow-forever/components/classes/ClassNavLinks";
import ClassPickerList from "@/games/wow-forever/components/classes/ClassPickerList";
import ClassProficienciesSection from "@/games/wow-forever/components/classes/ClassProficienciesSection";
import ClassRacesLoader from "@/games/wow-forever/components/classes/ClassRacesLoader";
import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { findClass } from "@mygamingassistant/api-client/wow/data/classes";
import { CLASSES_PATH } from "@mygamingassistant/api-client/wow/data/classes/classesConfig";
import { CLASS_PROFICIENCIES } from "@mygamingassistant/api-client/wow/data/gear/classProficiencies";
import { useDocumentTitle } from "@/games/wow-forever/hooks/useDocumentTitle";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { ClassDetailsFile } from "@mygamingassistant/api-client/wow/types/classes/classDetailsFile";
import classDetailsRaw from "@mygamingassistant/api-client/wow/data/classes/classDetails.json";
import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";
import { classRolesLabel, resourceLabel } from "@mygamingassistant/api-client/wow/lib/classes/classRoleLabel";

const CLASS_DETAILS = (classDetailsRaw as unknown as ClassDetailsFile).classes;

/** /wow-forever/classes/:class — class hub page: icon, roles, races, proficiencies and links. */
export default function WowClassPage() {
  const { class: classParam } = useParams<{ class: string }>();
  const wowClass = classParam ? findClass(classParam) : undefined;
  useDocumentTitle(wowClass ? `${wowClass.name} · WoW Forever` : CLASSES_COPY.documentTitle);

  if (!classParam || !wowClass) {
    return (
      <div className="p-4 sm:p-8 space-y-4 max-w-4xl">
        <WowPageHeader
          title={CLASSES_COPY.title}
          subtitle={CLASSES_COPY.pickSubtitle}
          backTo="/wow-forever"
          backLabel="Back to WoW Forever"
        />
        <EmptyStateNote message={classParam ? CLASSES_COPY.unknownClass(classParam) : CLASSES_COPY.pickPrompt} />
        <ClassPickerList />
      </div>
    );
  }

  const detail = CLASS_DETAILS[wowClass.id];
  const proficiency = CLASS_PROFICIENCIES[wowClass.id];
  const roles = classRolesLabel(wowClass);

  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-4xl">
      <WowPageHeader
        title={wowClass.name}
        subtitle={CLASSES_COPY.classSubtitle}
        backTo={CLASSES_PATH}
        backLabel={CLASSES_COPY.allClassesLabel}
      />

      {/* Class header: icon, roles, resource */}
      <div className="flex items-center gap-4" data-testid="class-page-header">
        {detail ? <GameIcon icon={fileIcon(detail.icon)} size={48} alt={wowClass.name} /> : null}
        <div className="space-y-1.5">
          <h2 className="text-xl font-semibold">{wowClass.name}</h2>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">{roles}</span>
            {detail ? (
              <span
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium"
                data-testid="class-resource"
              >
                {resourceLabel(detail.resource)}
                <ProvenanceBadge provenance={PROVENANCE.client} />
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <ClassRacesLoader classId={wowClass.id} />

      {proficiency ? <ClassProficienciesSection proficiency={proficiency} /> : null}
      <ClassChangesLoader classId={wowClass.id} />
      <ClassNavLinks classId={wowClass.id} wowClass={wowClass} />
    </div>
  );
}
