import ClassLinkPicker from "@/games/wow-forever/components/shared/ClassLinkPicker";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { TALENTS_PATH } from "@mygamingassistant/api-client/wow/data/talents/talentConfig";

/** The calculator's class links. */
export default function TalentClassPicker({ current }: { current: WowClassId | null }) {
  return <ClassLinkPicker basePath={TALENTS_PATH} current={current} testId="talent-class-picker" />;
}
