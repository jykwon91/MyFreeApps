import ClassCard from "@/games/wow-forever/components/classes/ClassCard";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { WOW_CLASSES } from "@mygamingassistant/api-client/wow/data/classes";
import { useDocumentTitle } from "@/games/wow-forever/hooks/useDocumentTitle";
import type { ClassDetailsFile } from "@mygamingassistant/api-client/wow/types/classes/classDetailsFile";
import classDetailsRaw from "@mygamingassistant/api-client/wow/data/classes/classDetails.json";
import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";

const CLASS_DETAILS = (classDetailsRaw as unknown as ClassDetailsFile).classes;

/** /wow-forever/classes — the nine playable classes with their icon, name and roles. */
export default function WowClassesPage() {
  useDocumentTitle(CLASSES_COPY.documentTitle);
  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-4xl">
      <WowPageHeader
        title={CLASSES_COPY.title}
        subtitle={CLASSES_COPY.indexSubtitle}
        backTo="/wow-forever"
        backLabel="Back to WoW Forever"
      />
      <section aria-label={CLASSES_COPY.allClassesLabel}>
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {WOW_CLASSES.map((wowClass) => {
            const detail = CLASS_DETAILS[wowClass.id];
            if (!detail) return null;
            return (
              <li key={wowClass.id}>
                <ClassCard wowClass={wowClass} detail={detail} />
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
