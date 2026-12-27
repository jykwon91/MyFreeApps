/**
 * ZoneHoverTooltip — the name + lineup count chip shown at the bottom of the
 * minimap while a zone polygon is hovered.
 */
interface Props {
  name: string;
  count: number;
}

export default function ZoneHoverTooltip({ name, count }: Props) {
  return (
    <div className="absolute bottom-2 left-1/2 -translate-x-1/2 pointer-events-none z-10 px-2 py-1 rounded-md bg-card text-card-foreground border text-xs shadow-md whitespace-nowrap">
      <span className="font-semibold">{name}</span>
      <span className="ml-1.5 text-muted-foreground">
        {count} lineup{count !== 1 ? "s" : ""}
      </span>
    </div>
  );
}
