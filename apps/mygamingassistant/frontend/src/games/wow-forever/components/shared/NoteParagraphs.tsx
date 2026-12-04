import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import type { NoteSegment } from "@mygamingassistant/api-client/wow/types/shared/noteSegment";

/** Paragraphs of words with provenance badges between them. */
export default function NoteParagraphs({ paragraphs }: { paragraphs: readonly (readonly NoteSegment[])[] }) {
  return (
    <>
      {paragraphs.map((segments, i) => (
        <p key={i}>
          {segments.map((segment, j) =>
            typeof segment === "string" ? segment : <ProvenanceBadge key={j} provenance={segment.provenance} />,
          )}
        </p>
      ))}
    </>
  );
}
