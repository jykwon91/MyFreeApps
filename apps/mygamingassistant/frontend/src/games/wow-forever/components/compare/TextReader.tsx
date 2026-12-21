import { useState } from "react";
import { Button } from "@platform/ui";
import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { MAX_TOOLTIP_TEXT_CHARS } from "@mygamingassistant/api-client/wow/data/compare/compareConfig";
import { parseTooltipText, type ParsedTooltip } from "@mygamingassistant/api-client/wow/parsing/parseTooltipText";

interface TextReaderProps {
  itemLabel: string;
  onRead: (parsed: ParsedTooltip) => void;
}

/** Paste a tooltip's text and read it in the browser — no upload, no account. */
export default function TextReader({ itemLabel, onRead }: TextReaderProps) {
  const [text, setText] = useState("");
  const textareaId = `tooltip-text-${itemLabel.replace(/\W+/g, "-")}`;
  return (
    <div className="space-y-2">
      <label htmlFor={textareaId} className="block text-xs font-medium text-muted-foreground">
        {COMPARE_COPY.textLabel}
      </label>
      <textarea
        id={textareaId}
        value={text}
        maxLength={MAX_TOOLTIP_TEXT_CHARS}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        placeholder={COMPARE_COPY.textPlaceholder}
        className="w-full border rounded-md px-3 py-2 text-sm bg-card font-mono"
      />
      <Button variant="secondary" size="sm" disabled={text.trim() === ""} onClick={() => onRead(parseTooltipText(text))}>
        {COMPARE_COPY.readText}
      </Button>
    </div>
  );
}
