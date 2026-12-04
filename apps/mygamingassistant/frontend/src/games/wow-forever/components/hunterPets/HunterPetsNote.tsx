import NoteParagraphs from "@/games/wow-forever/components/shared/NoteParagraphs";
import { HUNTER_PETS_COPY, hunterPetsNoteParagraphs } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";

interface HunterPetsNoteProps {
  /** How many listed beasts the Forever client has met; null while the data loads. */
  seenCount: number | null;
}

/** Where the three lists come from. */
export default function HunterPetsNote({ seenCount }: HunterPetsNoteProps) {
  return (
    <details className="rounded-xl border bg-card p-3 text-sm sm:p-4" data-testid="hunter-pets-note">
      <summary className="min-h-[44px] cursor-pointer content-center font-medium">{HUNTER_PETS_COPY.noteTitle}</summary>
      <div className="mt-2 space-y-2 text-muted-foreground">
        <NoteParagraphs paragraphs={hunterPetsNoteParagraphs(seenCount)} />
      </div>
    </details>
  );
}
