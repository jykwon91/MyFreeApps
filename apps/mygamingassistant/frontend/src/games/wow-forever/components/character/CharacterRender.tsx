import { UserRound } from "lucide-react";
import { useImageFailed } from "@mygamingassistant/api-client/wow/hooks/useImageFailed";
import { characterRenderUrl } from "@mygamingassistant/api-client/wow/lib/character/characterRenderUrl";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";

interface CharacterRenderProps {
  slug: string;
  name: string;
  hasRender: boolean;
}

/** Blizzard's picture of the character in their gear, or a plain placeholder when there's none. */
export default function CharacterRender({ slug, name, hasRender }: CharacterRenderProps) {
  const src = characterRenderUrl(slug);
  const { failed, onError } = useImageFailed(src);
  const showImage = hasRender && !failed;
  return (
    <figure className="flex h-72 items-end justify-center rounded-xl bg-gradient-to-b from-slate-800 to-slate-950 p-3 sm:h-96">
      {showImage ? (
        <img
          src={src}
          alt={CHARACTER_COPY.renderAlt(name)}
          className="max-h-full max-w-full object-contain drop-shadow-xl"
          onError={onError}
        />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-300">
          <UserRound className="h-16 w-16" aria-hidden />
          <figcaption className="text-sm">{CHARACTER_COPY.noRender}</figcaption>
        </div>
      )}
    </figure>
  );
}
