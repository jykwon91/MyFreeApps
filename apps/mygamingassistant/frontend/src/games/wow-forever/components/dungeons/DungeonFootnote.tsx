import { DUNGEON_FOOTNOTE } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonFootnoteCopy";

/** Where each part of the dungeon pages comes from, and what isn't listed. */
export default function DungeonFootnote({ clientBuild }: { clientBuild: string }) {
  return (
    <aside className="rounded-xl border bg-card p-4 space-y-2 text-xs text-muted-foreground">
      {DUNGEON_FOOTNOTE.paragraphs(clientBuild).map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
    </aside>
  );
}
