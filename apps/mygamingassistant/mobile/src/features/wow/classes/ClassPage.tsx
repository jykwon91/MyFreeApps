import type { WowClass } from "@mygamingassistant/api-client/wow/data/classes";
import { CLASS_PROFICIENCIES } from "@mygamingassistant/api-client/wow/data/gear/classProficiencies";
import ClassChangesSection from "./ClassChangesSection";
import ClassOverview from "./ClassOverview";
import ClassProficienciesSection from "./ClassProficienciesSection";
import ClassRacesSection from "./ClassRacesSection";
import ClassToolsSection from "./ClassToolsSection";

/** One class: its roles and resource, races, proficiencies, what Forever changed and the pages about it. */
export default function ClassPage({ wowClass }: { wowClass: WowClass }) {
  return (
    <>
      <ClassOverview wowClass={wowClass} />
      <ClassRacesSection classId={wowClass.id} />
      <ClassProficienciesSection proficiency={CLASS_PROFICIENCIES[wowClass.id]} />
      <ClassChangesSection classId={wowClass.id} className={wowClass.name} />
      <ClassToolsSection wowClass={wowClass} />
    </>
  );
}
