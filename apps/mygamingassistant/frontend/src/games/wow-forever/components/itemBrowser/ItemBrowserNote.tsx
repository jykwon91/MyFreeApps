import NoteParagraphs from "@/games/wow-forever/components/shared/NoteParagraphs";
import { ITEM_BROWSER_COPY, itemBrowserNoteParagraphs } from "@mygamingassistant/api-client/wow/data/itemBrowser/itemBrowserCopy";

/** Where the list comes from and what "Changed" / "New in Forever" mean. */
export default function ItemBrowserNote({ clientBuild }: { clientBuild: string | null }) {
  return (
    <details className="rounded-xl border bg-card p-3 text-sm sm:p-4" data-testid="item-browser-note">
      <summary className="min-h-[44px] cursor-pointer content-center font-medium">{ITEM_BROWSER_COPY.noteTitle}</summary>
      <div className="mt-2 space-y-2 text-muted-foreground">
        <NoteParagraphs paragraphs={itemBrowserNoteParagraphs(clientBuild)} />
        <p>{ITEM_BROWSER_COPY.openItemHint}</p>
      </div>
    </details>
  );
}
