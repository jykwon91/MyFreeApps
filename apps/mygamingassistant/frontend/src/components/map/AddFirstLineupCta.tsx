import { Link } from "react-router-dom";

interface Props {
  gameSlug: string;
  mapSlug: string;
  mapName: string;
}

/** The truly-empty-map call to action: no lineups at all and no filter narrowing the set. */
export default function AddFirstLineupCta({ gameSlug, mapSlug, mapName }: Props) {
  return (
    <div className="mt-6 text-center">
      <Link
        to={`/lineups/new?game=${gameSlug}&map=${mapSlug}`}
        className="text-sm text-primary hover:underline"
      >
        Add the first lineup for {mapName}
      </Link>
    </div>
  );
}
