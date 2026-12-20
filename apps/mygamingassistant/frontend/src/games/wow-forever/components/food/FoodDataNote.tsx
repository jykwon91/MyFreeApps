import NoteParagraphs from "@/games/wow-forever/components/shared/NoteParagraphs";
import { foodPickerNoteParagraphs } from "@mygamingassistant/api-client/wow/data/food/foodNoteCopy";
import { FOOD_DATA_BUILD } from "@mygamingassistant/api-client/wow/data/food/foodData";

/** Where the numbers come from and what isn't known yet. One note, under the results. */
export default function FoodDataNote({ weightsLabel }: { weightsLabel: string }) {
  return (
    <aside className="rounded-xl border bg-card p-4 space-y-2 text-xs text-muted-foreground">
      <NoteParagraphs paragraphs={foodPickerNoteParagraphs(weightsLabel, FOOD_DATA_BUILD)} />
    </aside>
  );
}
