import { Link } from "react-router-dom";
import { ADVISOR_COPY, ADVISOR_PATH, ADVISOR_TAGLINE } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";

/** The way in, at the top of the hub and the character page. */
export default function AdvisorLink() {
  return (
    <Link to={ADVISOR_PATH} data-testid="advisor-link" className="block rounded-xl border-2 border-primary bg-card p-4 min-h-[44px] hover:bg-muted">
      <span className="block text-base font-semibold">{ADVISOR_COPY.linkTitle}</span>
      <span className="block text-sm text-muted-foreground">{ADVISOR_TAGLINE}</span>
    </Link>
  );
}
