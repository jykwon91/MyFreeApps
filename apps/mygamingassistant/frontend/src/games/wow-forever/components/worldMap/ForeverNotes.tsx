import { OutboundLink } from "@platform/ui/discord-activity";
import { FOREVER_NOTES } from "@mygamingassistant/api-client/wow/data/worldMap/foreverNotes";

/** Forever-specific travel facts that the Classic data can't know. */
export default function ForeverNotes() {
  return (
    <section aria-labelledby="wm-notes" className="rounded-xl border bg-card p-4 space-y-2">
      <h2 id="wm-notes" className="text-lg font-semibold">
        Good to know in Forever
      </h2>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {FOREVER_NOTES.map((note) => (
          <li key={note.id}>
            {note.text}
            {note.source && (
              <>
                {" "}
                <OutboundLink href={note.source.url} className="text-xs text-primary underline">
                  {note.source.label}
                </OutboundLink>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
