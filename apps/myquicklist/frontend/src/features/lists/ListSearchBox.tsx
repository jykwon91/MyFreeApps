import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useDebouncedValue } from "@platform/ui";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import { SEARCH_DEBOUNCE_MS } from "@myquicklist/api-client/constants/listsSearchParams";

const FIELD_ID = "lists-search";

interface ListSearchBoxProps {
  /** The search in the URL. */
  query: string;
  onQueryChange: (query: string) => void;
}

/**
 * Search over every list. Typing reaches the URL 300 ms after the last key;
 * a search the URL brings back (Back, Forward) fills the box again.
 */
export default function ListSearchBox({ query, onQueryChange }: ListSearchBoxProps) {
  const [value, setValue] = useState(query);
  const [shownQuery, setShownQuery] = useState(query);
  const debounced = useDebouncedValue(value, SEARCH_DEBOUNCE_MS).trim();
  const latestQuery = useRef(query);
  const fieldRef = useRef<HTMLInputElement>(null);

  if (query !== shownQuery) {
    setShownQuery(query);
    if (query !== debounced) setValue(query);
  }

  useEffect(() => {
    latestQuery.current = query;
  }, [query]);

  useEffect(() => {
    if (debounced !== latestQuery.current) onQueryChange(debounced);
  }, [debounced, onQueryChange]);

  function clear() {
    setValue("");
    onQueryChange("");
    fieldRef.current?.focus();
  }

  return (
    <div className="relative">
      <label htmlFor={FIELD_ID} className="sr-only">
        {LISTS_COPY.searchLabel}
      </label>
      <input
        id={FIELD_ID}
        ref={fieldRef}
        type="search"
        value={value}
        placeholder={LISTS_COPY.searchLabel}
        onChange={(event) => setValue(event.target.value)}
        className="h-11 w-full rounded-lg border bg-card pl-3 pr-12 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-search-cancel-button]:appearance-none"
      />
      {value !== "" ? (
        <button
          type="button"
          onClick={clear}
          aria-label={LISTS_COPY.clearSearch}
          className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X size={18} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
