import { useId, useState, type FormEvent } from "react";
import { LoadingButton } from "@platform/ui";
import { CHARACTER_GEAR_NOTE } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { CHARACTER_BAD_NAME_MESSAGE } from "@mygamingassistant/api-client/wow/lib/character/characterLookupProblem";
import { characterNameFromSlug, characterSlugFromName } from "@mygamingassistant/api-client/wow/lib/character/characterSlug";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";

interface CharacterLookupFormProps {
  recent: readonly string[];
  /** The character on screen, so its chip shows as current. */
  currentSlug: string | null;
  busy: boolean;
  onLookup: (slug: string) => void;
  /** The small print under the form; defaults to the gear note. */
  note?: string;
}

/** First name + surname → the character, plus one-tap chips for names looked up before. */
export default function CharacterLookupForm({ recent, currentSlug, busy, onLookup, note = CHARACTER_GEAR_NOTE }: CharacterLookupFormProps) {
  const inputId = useId();
  const errorId = useId();
  const [name, setName] = useState("");
  const [invalid, setInvalid] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const slug = characterSlugFromName(name);
    setInvalid(slug === null);
    if (slug !== null) {
      onLookup(slug);
      setName("");
    }
  };

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4" aria-label="Look up a character">
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1">
          <label htmlFor={inputId} className="block text-sm font-medium">
            {CHARACTER_COPY.lookupLabel}
          </label>
          <input
            id={inputId}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={CHARACTER_COPY.lookupPlaceholder}
            autoComplete="off"
            aria-invalid={invalid}
            aria-describedby={invalid ? errorId : undefined}
            className="w-full min-h-[44px] rounded-md border bg-background px-3 py-2 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <LoadingButton type="submit" isLoading={busy} loadingText={CHARACTER_COPY.lookingUp} className="min-h-[44px]">
          {CHARACTER_COPY.lookUp}
        </LoadingButton>
      </form>
      {invalid ? (
        <p id={errorId} className="text-sm text-destructive">
          {CHARACTER_BAD_NAME_MESSAGE}
        </p>
      ) : null}
      {recent.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={CHARACTER_COPY.recent}>
          <span className="text-xs text-muted-foreground">{CHARACTER_COPY.recent}:</span>
          {recent.map((slug) => (
            <button
              key={slug}
              type="button"
              onClick={() => onLookup(slug)}
              aria-pressed={slug === currentSlug}
              className="min-h-[36px] rounded-full border px-3 text-sm hover:bg-muted/40 aria-pressed:bg-muted aria-pressed:font-medium"
            >
              {characterNameFromSlug(slug)}
            </button>
          ))}
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground">{note}</p>
    </section>
  );
}
