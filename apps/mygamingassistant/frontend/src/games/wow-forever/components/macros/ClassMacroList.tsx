import MacroClassPicker from "@/games/wow-forever/components/macros/MacroClassPicker";
import MacroClassSection from "@/games/wow-forever/components/macros/MacroClassSection";
import { useMacroClassFilter } from "@mygamingassistant/api-client/wow/hooks/useMacroClassFilter";
import { macroClassGroups } from "@mygamingassistant/api-client/wow/lib/macros/macroCatalog";
import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";

/** "Ready-made macros by class": every class's macros, or the one class picked. */
export default function ClassMacroList() {
  const [filter, setFilter] = useMacroClassFilter();
  return (
    <section aria-labelledby="class-macros-heading" className="space-y-4">
      <div className="space-y-1">
        <h2 id="class-macros-heading" className="text-lg font-semibold">
          {MACROS_COPY.classListHeading}
        </h2>
        <p className="text-sm text-muted-foreground">{MACROS_COPY.classListIntro}</p>
      </div>
      <MacroClassPicker value={filter} onChange={setFilter} />
      {macroClassGroups(filter).map((group) => (
        <MacroClassSection key={group.wowClass.id} group={group} />
      ))}
    </section>
  );
}
