import type { WowClass } from "@mygamingassistant/api-client/wow/data/classes";
import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";
import { classToolLinks } from "@mygamingassistant/api-client/wow/lib/classes/classToolLinks";
import { MoreRow } from "@platform/mobile";
import type { Href } from "expo-router";
import { wowPhoneHref } from "../../../utils/wowPhoneHref";
import SectionCard from "../shared/SectionCard";

/** The app's other pages about the class. Hidden while it has none of them. */
export default function ClassToolsSection({ wowClass }: { wowClass: WowClass }) {
  const links = classToolLinks(wowClass).flatMap((link) => {
    const screen: Href | null = wowPhoneHref(link.href);
    return screen === null ? [] : [{ label: link.label, description: link.description, screen }];
  });
  if (links.length === 0) return null;
  return (
    <SectionCard title={CLASSES_COPY.toolsFor(wowClass.name)}>
      {links.map((item) => (
        <MoreRow item={item} key={item.label} />
      ))}
    </SectionCard>
  );
}
