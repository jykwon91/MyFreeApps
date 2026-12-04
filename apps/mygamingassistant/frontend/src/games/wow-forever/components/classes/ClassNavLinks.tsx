import ClassNavLink from "@/games/wow-forever/components/classes/ClassNavLink";
import type { WowClass } from "@mygamingassistant/api-client/wow/data/classes";
import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";
import { classToolLinks } from "@mygamingassistant/api-client/wow/lib/classes/classToolLinks";

/** Links to per-class pages from the class hub: spellbook, talents, macros, downrank, map, changes. */
export default function ClassNavLinks({ wowClass }: { wowClass: WowClass }) {
  return (
    <section aria-labelledby="class-links-heading" className="space-y-2">
      <h2 id="class-links-heading" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {CLASSES_COPY.toolsFor(wowClass.name)}
      </h2>
      <nav aria-label={CLASSES_COPY.pagesOf(wowClass.name)} className="flex flex-col gap-2">
        {classToolLinks(wowClass).map((link) => (
          <ClassNavLink key={link.label} to={link.href} label={link.label} description={link.description} />
        ))}
      </nav>
    </section>
  );
}
