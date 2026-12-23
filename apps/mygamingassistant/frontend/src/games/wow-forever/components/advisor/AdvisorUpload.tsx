import { AlertBox, Button } from "@platform/ui";
import { useReadBagFiles } from "@/games/wow-forever/hooks/useReadBagFiles";
import { ADVISOR_UPLOAD_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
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
        {ADVISOR_UPLOAD_COPY.title}
      </h2>
      <p className="text-muted-foreground">
        {ADVISOR_UPLOAD_COPY.introBeforeReload}
        <code>{ADVISOR_UPLOAD_COPY.reload}</code>
        {ADVISOR_UPLOAD_COPY.introBeforePath}
        <code className="break-all">{ADVISOR_UPLOAD_COPY.folder}</code>
        {ADVISOR_UPLOAD_COPY.introAfterPath}
      </p>
      <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
        <li>
          <code>{ADVISOR_UPLOAD_COPY.syndicatorFile}</code>
          {ADVISOR_UPLOAD_COPY.syndicatorAbout}
        </li>
        <li>
          <code>{ADVISOR_UPLOAD_COPY.professionsFile}</code>
          {ADVISOR_UPLOAD_COPY.professionsAbout}
        </li>
      </ul>
      <label className="block space-y-1">
        <span className="font-medium">{reading ? "Reading…" : ADVISOR_UPLOAD_COPY.choose}</span>
        <input type="file" accept=".lua,text/plain" multiple disabled={reading} onChange={(e) => void pickFiles(e)} className="block min-h-[44px] w-full" />
      </label>
      <p className="text-muted-foreground">{ADVISOR_UPLOAD_COPY.stays}</p>
      {error ? <AlertBox variant="error">{error}</AlertBox> : null}
      {has ? (
        <Button type="button" variant="secondary" size="sm" onClick={clear} className="min-h-[44px]">
          {ADVISOR_UPLOAD_COPY.forget}
        </Button>
      ) : null}
    </section>
  );
}
