import { useReadBagFiles } from "@/games/wow-forever/hooks/useReadBagFiles";
import { OWNED_COPY } from "@mygamingassistant/api-client/wow/data/owned/ownedCopy";
import type { BagsFileButtonProps } from "@/games/wow-forever/types/owned/bagsFileButtonProps";

/** One tap to pick Syndicator.lua; read in the browser and kept on this device. */
export default function BagsFileButton({ fullName, label }: BagsFileButtonProps) {
  const { reading, error, pickFiles } = useReadBagFiles(fullName);
  return (
    <span className="inline-flex flex-col gap-1">
      <label
        className={`inline-flex min-h-[44px] cursor-pointer items-center rounded-md border px-4 text-sm hover:bg-muted focus-within:ring-2 focus-within:ring-primary ${reading ? "opacity-50" : ""}`}
      >
        {reading ? OWNED_COPY.readingFile : label}
        <input type="file" accept=".lua,text/plain" disabled={reading} onChange={(e) => void pickFiles(e)} className="sr-only" data-testid="owned-bags-file" />
      </label>
      {error ? (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      ) : null}
    </span>
  );
}
