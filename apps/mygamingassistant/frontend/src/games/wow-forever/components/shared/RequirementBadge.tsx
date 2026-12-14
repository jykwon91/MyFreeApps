/** What an item needs before it can be equipped, e.g. "Needs Engineering 225". */
export default function RequirementBadge({ text }: { text: string }) {
  return (
    <span className="inline-block w-fit rounded border px-1.5 py-0.5 text-xs text-muted-foreground" data-testid="requirement-badge">
      {text}
    </span>
  );
}
