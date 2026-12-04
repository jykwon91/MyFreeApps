import { useState } from "react";
import { useLocation } from "react-router-dom";
import LoginErrorCard from "@/games/wow-forever/components/serverStatus/loginErrors/LoginErrorCard";
import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import { LOGIN_HELP_COPY } from "@mygamingassistant/api-client/wow/data/serverStatus/serverStatusCopy";
import { LOGIN_ERRORS } from "@mygamingassistant/api-client/wow/data/serverStatus/loginErrors";
import { useScrollToHash } from "@/games/wow-forever/hooks/useScrollToHash";
import { loginErrorAnchor, searchLoginErrors } from "@mygamingassistant/api-client/wow/lib/serverStatus/searchLoginErrors";

/** Common login and connection errors, searchable by code or words, each with a `#err-…` link. */
export default function LoginErrorHelp() {
  const [query, setQuery] = useState("");
  const { hash } = useLocation();
  const target = decodeURIComponent(hash.slice(1));
  const matches = searchLoginErrors(LOGIN_ERRORS, query);
  useScrollToHash(true);
  return (
    <section aria-labelledby="login-help-heading" className="rounded-xl border bg-card p-4 sm:p-5 space-y-3">
      <div className="space-y-1">
        <h2 id="login-help-heading" className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          {LOGIN_HELP_COPY.heading}
        </h2>
        <p className="text-sm text-muted-foreground">{LOGIN_HELP_COPY.intro}</p>
      </div>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={LOGIN_HELP_COPY.searchPlaceholder}
        aria-label={LOGIN_HELP_COPY.searchLabel}
        className="w-full rounded-md border bg-background px-3 py-2 text-sm min-h-[44px] focus:outline-none focus:ring-2 focus:ring-primary"
      />
      {matches.length === 0 ? (
        <EmptyStateNote message={LOGIN_HELP_COPY.noMatch} />
      ) : (
        <ul aria-label="Login errors" className="space-y-3">
          {matches.map((entry) => (
            <LoginErrorCard key={entry.id} entry={entry} targeted={loginErrorAnchor(entry) === target} />
          ))}
        </ul>
      )}
    </section>
  );
}
