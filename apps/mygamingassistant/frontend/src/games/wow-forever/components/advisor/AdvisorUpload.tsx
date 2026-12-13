import { useState, type ChangeEvent } from "react";
import { AlertBox, Button, showError, showSuccess } from "@platform/ui";
import { useAdvisorUploads } from "@mygamingassistant/api-client/wow/hooks/useAdvisorUploads";
import { addUpload } from "@mygamingassistant/api-client/wow/lib/advisor/readUpload";

interface AdvisorUploadProps {
  /** "Jason Kwon": whose bags to read from the file. */
  fullName: string;
}

/** The game's two files with what Blizzard doesn't send: bags, bank and craft cooldowns. Read in the browser; never sent. */
export default function AdvisorUpload({ fullName }: AdvisorUploadProps) {
  const [uploads, save, clear] = useAdvisorUploads();
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const has = Object.keys(uploads.bags).length > 0 || uploads.log !== null;

  async function pickFiles(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const files = [...(input.files ?? [])];
    if (files.length === 0) return;
    setReading(true);
    setError(null);
    let next = uploads;
    try {
      for (const file of files) next = addUpload(next, await file.text(), file.lastModified, fullName);
      save(next);
      showSuccess("File read. The advice is up to date with it.");
    } catch (e) {
      const message = e instanceof Error ? e.message : "That file couldn't be read.";
      setError(message);
      showError(message);
    }
    setReading(false);
    // So picking the same file again (after the game rewrote it) is noticed.
    input.value = "";
  }

  return (
    <section aria-labelledby="advisor-upload" className="rounded-xl border bg-card p-4 space-y-3 text-sm">
      <h2 id="advisor-upload" className="text-lg font-semibold">
        Add your bags and bank
      </h2>
      <p className="text-muted-foreground">
        Blizzard doesn&apos;t send what you carry. In the game, open your bank once, then type <code>/reload</code> or log out. Then pick
        these from your game folder under <code className="break-all">WTF\Account\&lt;account&gt;\SavedVariables\</code>:
      </p>
      <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
        <li>
          <code>Syndicator.lua</code> (from the Syndicator addon): bags, bank, mail and auctions.
        </li>
        <li>
          <code>MGAProfessions.lua</code> (optional): when your craft cooldowns are ready.
        </li>
      </ul>
      <label className="block space-y-1">
        <span className="font-medium">{reading ? "Reading…" : "Choose the files"}</span>
        <input type="file" accept=".lua,text/plain" multiple disabled={reading} onChange={(e) => void pickFiles(e)} className="block min-h-[44px] w-full" />
      </label>
      <p className="text-muted-foreground">They are read on this device and stay here. Nothing is uploaded.</p>
      {error ? <AlertBox variant="error">{error}</AlertBox> : null}
      {has ? (
        <Button type="button" variant="secondary" size="sm" onClick={clear} className="min-h-[44px]">
          Forget my files
        </Button>
      ) : null}
    </section>
  );
}
