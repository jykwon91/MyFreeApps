import { Link } from "react-router-dom";
import AdviceGetsBlock from "@/games/wow-forever/components/advisor/AdviceGetsBlock";
import AdviceIconView from "@/games/wow-forever/components/advisor/AdviceIconView";
import AdviceLineView from "@/games/wow-forever/components/advisor/AdviceLineView";
import AdviceReplacesBlock from "@/games/wow-forever/components/advisor/AdviceReplacesBlock";
import { ADVICE_LINK_CLASS } from "@/games/wow-forever/components/advisor/adviceStyles";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import type { AdviceFlag } from "@mygamingassistant/api-client/wow/types/advisor/adviceFlag";
import { ADVISOR_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";

const SUMMARY_CLASS = "min-h-[44px] flex items-center cursor-pointer font-medium text-primary";

/** One thing to do: what, what you get, what it replaces, the next step; only the basis is tucked away. */
export default function AdviceFlagCard({ flag }: { flag: AdviceFlag }) {
  return (
    <li data-testid="advice-flag" data-kind={flag.kind} className="rounded-xl border bg-card p-4 space-y-3 text-sm">
      <div className="flex items-start gap-3">
        <AdviceIconView icon={flag.icon} />
        <h3 className="min-w-0 text-base font-semibold break-words">{flag.title}</h3>
      </div>
      <p className="break-words">
        {flag.why} {flag.proof ? <ProvenanceBadge {...flag.proof} /> : null}
      </p>
      {flag.gets ? <AdviceGetsBlock gets={flag.gets} /> : null}
      {flag.replaces ? <AdviceReplacesBlock replaces={flag.replaces} /> : null}
      <div data-testid="advice-steps">
        <h4 className="font-medium">{ADVISOR_COPY.nextStep}</h4>
        <ol className="list-decimal pl-5 space-y-1">
          {flag.steps.map((line, index) => (
            <AdviceLineView key={`${line.text}-${index}`} line={line} />
          ))}
        </ol>
      </div>
      {flag.unconfirmed && flag.unconfirmed.length > 0 ? (
        <div data-testid="advice-unconfirmed" className="rounded-lg border border-amber-500/60 p-2 space-y-1">
          <p className="font-medium">{ADVISOR_COPY.notConfirmed}</p>
          {flag.unconfirmed.map((line) => (
            <p key={line} className="text-muted-foreground break-words">
              {line}
            </p>
          ))}
        </div>
      ) : null}
      {flag.more ? (
        <details>
          <summary className={SUMMARY_CLASS}>{flag.more.title}</summary>
          <ul className="space-y-1">
            {flag.more.lines.map((line, index) => (
              <AdviceLineView key={`${line.text}-${index}`} line={line} />
            ))}
          </ul>
        </details>
      ) : null}
      {flag.evidence.length > 0 ? (
        <details>
          <summary className={SUMMARY_CLASS}>{ADVISOR_COPY.basedOn}</summary>
          <ul className="list-disc pl-5 space-y-1 text-muted-foreground break-words">
            {flag.evidence.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      ) : null}
      {flag.links.length > 0 ? (
        <div className="flex flex-wrap gap-x-4">
          {flag.links.map((link) => (
            <Link key={link.to} to={link.to} className={ADVICE_LINK_CLASS}>
              {link.label}
            </Link>
          ))}
        </div>
      ) : null}
    </li>
  );
}
