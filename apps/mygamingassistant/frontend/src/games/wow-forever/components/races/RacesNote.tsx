import NoteParagraphs from "@/games/wow-forever/components/shared/NoteParagraphs";
import { RACES_COPY, RACES_NOTE_PARAGRAPHS } from "@mygamingassistant/api-client/wow/data/races/racesCopy";

/** Where the races and racials come from, what each status means, and what "?" is. */
export default function RacesNote() {
  return (
    <details className="rounded-xl border bg-card p-3 text-sm sm:p-4" data-testid="races-note">
      <summary className="min-h-[44px] cursor-pointer content-center font-medium">{RACES_COPY.noteTitle}</summary>
      <div className="mt-2 space-y-2 text-muted-foreground">
        <NoteParagraphs paragraphs={RACES_NOTE_PARAGRAPHS} />
      </div>
    </details>
  );
}
