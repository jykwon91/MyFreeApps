import { useMemo } from "react";
import type { WorldPoint } from "@mygamingassistant/api-client/wow/types/worldMap";
import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import {
  SKETCH_GROUND_RADIUS,
  sketchBox,
  sketchHasLevels,
  sketchLabelAt,
  sketchLevelRuns,
  sketchLine,
  sketchUnit,
  sketchX as sx,
  sketchY as sy,
} from "@mygamingassistant/api-client/wow/worldMap/routeSketchGeometry";

/** A numbered line of the directions, marked where it starts. */
export interface SketchMark {
  number: number;
  at: WorldPoint;
}

interface RouteSketchProps {
  /** Walkable floor around the route (a faint backdrop). */
  ground: readonly WorldPoint[];
  path: readonly WorldPoint[];
  /** The line being hovered / focused, drawn heavier. */
  highlight: readonly WorldPoint[] | null;
  startLabel: string;
  endLabel: string;
  /** Accessible description of the drawing. */
  label: string;
  marks?: readonly SketchMark[];
}

/** Route colour by height band, highest first: lighter is higher. */
const LEVEL_CLASS = ["stroke-sky-300", "stroke-blue-500", "stroke-indigo-800 dark:stroke-indigo-400"] as const;

/**
 * A sketch of a route where there's no map art to draw it on — inside a
 * dungeon, a cave or a building — over the floor around it. Floors above
 * one another overlap: it's a sketch; the numbered lines are the directions.
 */
export default function RouteSketch(props: RouteSketchProps) {
  const { ground, path, highlight, startLabel, endLabel, label, marks = [] } = props;
  const box = useMemo(() => sketchBox(ground, path), [ground, path]);
  const runs = useMemo(() => sketchLevelRuns(path), [path]);
  if (!path.length) return null;
  const start = path[0];
  const end = path[path.length - 1];
  const levels = sketchHasLevels(runs);
  // Markers and labels in screen-ish units whatever the place's size.
  const unit = sketchUnit(box);

  return (
    <figure className="w-full max-w-md space-y-1">
      <svg
        role="img"
        aria-label={label}
        viewBox={`${box.x0} ${box.y0} ${box.w} ${box.h}`}
        className="w-full rounded-md border bg-muted"
        style={{ aspectRatio: `${box.w} / ${box.h}`, maxHeight: "28rem" }}
      >
        <g aria-hidden className="text-muted-foreground" fill="currentColor" opacity={0.3}>
          {ground.map((p, i) => (
            <circle key={i} cx={sx(p)} cy={sy(p)} r={SKETCH_GROUND_RADIUS} />
          ))}
        </g>
        {runs.map((run, i) => (
          <polyline
            key={i}
            aria-hidden
            points={sketchLine(run.points)}
            fill="none"
            className={LEVEL_CLASS[run.band]}
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {highlight && highlight.length > 1 && (
          <polyline
            aria-hidden
            points={sketchLine(highlight)}
            fill="none"
            className="stroke-amber-500 dark:stroke-amber-300"
            strokeWidth={6}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        )}
        <g aria-hidden fontSize={unit * 4.5} className="text-foreground" fill="currentColor">
          {marks.map((m) => (
            <g key={m.number}>
              <circle
                cx={sx(m.at)}
                cy={sy(m.at)}
                r={unit * 3.4}
                className="fill-white stroke-blue-600"
                strokeWidth={unit * 0.5}
              />
              <text
                x={sx(m.at)}
                y={sy(m.at) + unit * 1.4}
                textAnchor="middle"
                fontSize={unit * 4}
                fontWeight={700}
                className="fill-slate-900"
              >
                {m.number}
              </text>
            </g>
          ))}
          <circle
            cx={sx(start)}
            cy={sy(start)}
            r={unit * 2.2}
            className="fill-green-600 stroke-white"
            strokeWidth={unit * 0.6}
          />
          <circle
            cx={sx(end)}
            cy={sy(end)}
            r={unit * 2.2}
            className="fill-red-600 stroke-white"
            strokeWidth={unit * 0.6}
          />
          <text {...sketchLabelAt(start, unit, box.x0 + box.w / 2)}>
            {startLabel}
          </text>
          <text {...sketchLabelAt(end, unit, box.x0 + box.w / 2)}>{endLabel}</text>
          <text
            x={box.x0 + unit * 2}
            y={box.y0 + unit * 6}
            className="text-muted-foreground"
            fill="currentColor"
            fontWeight={600}
          >
            {DIRECTIONS_COPY.sketchNorthMark}
          </text>
        </g>
      </svg>
      <figcaption className="text-xs text-muted-foreground">
        {DIRECTIONS_COPY.sketchNorthUp}
        {levels && DIRECTIONS_COPY.sketchLighterHigher}
        {DIRECTIONS_COPY.sketchCaption}
      </figcaption>
    </figure>
  );
}
