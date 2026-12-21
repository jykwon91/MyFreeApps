import { AlertBox, Button } from "@platform/ui";
import { useReadBagFiles } from "@/games/wow-forever/hooks/useReadBagFiles";
import { useAdvisorUploads } from "@mygamingassistant/api-client/wow/hooks/useAdvisorUploads";

interface AdvisorUploadProps {
  /** "Test Character": whose bags to read from the file. */
  fullName: string;
}

/** The game's two files with what Blizzard doesn't send: bags, bank and craft cooldowns. Read in the browser; never sent. */
export default function AdvisorUpload({ fullName }: AdvisorUploadProps) {
  const [uploads, , clear] = useAdvisorUploads();
  const { reading, error, pickFiles } = useReadBagFiles(fullName);
  const has = Object.keys(uploads.bags).length > 0 || uploads.log !== null;

  return (
    <section id="advisor-upload" aria-labelledby="advisor-upload-title" className="rounded-xl border bg-card p-4 space-y-3 text-sm scroll-mt-4">
      <h2 id="advisor-upload-title" className="text-lg font-semibold">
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
