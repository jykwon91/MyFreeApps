import { Link } from "react-router-dom";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import type { AdviceFlag } from "@mygamingassistant/api-client/wow/types/advisor/adviceFlag";

/** One thing to do: what, why, what it's based on and how. */
export default function AdviceFlagCard({ flag }: { flag: AdviceFlag }) {
  return (
    <li data-testid="advice-flag" data-kind={flag.kind} className="rounded-xl border bg-card p-4 space-y-2 text-sm">
      <h3 className="text-base font-semibold break-words">{flag.title}</h3>
      <p className="break-words">
        {flag.why} {flag.proof ? <ProvenanceBadge {...flag.proof} /> : null}
      </p>
      <details>
        <summary className="min-h-[44px] flex items-center cursor-pointer font-medium text-primary">How, and what this is based on</summary>
        <div className="space-y-2 break-words">
          <ol className="list-decimal pl-5 space-y-1">
            {flag.how.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
          <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
            {flag.evidence.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      </details>
      {flag.links.length > 0 ? (
        <div className="flex flex-wrap gap-x-4">
          {flag.links.map((link) => (
            <Link key={link.to} to={link.to} className="inline-flex min-h-[44px] items-center text-primary underline underline-offset-2">
              {link.label}
            </Link>
          ))}
        </div>
      ) : null}
    </li>
  );
}
