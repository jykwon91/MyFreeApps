import { useState } from "react";
import clsx from "clsx";
import RouteSketch from "@/games/wow-forever/components/worldMap/RouteSketch";
import { formatYards } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import type { InsideRun } from "@mygamingassistant/api-client/wow/worldMap/insideRuns";
import { insideClimbText, insideSketchText } from "@mygamingassistant/api-client/wow/worldMap/insideSketchText";

interface InsideSketchProps {
  run: InsideRun;
  /** Where the walk ends — the sketch's end marker when the walk ends in here. */
  destination: string;
}

/**
 * The part of a walk inside a cave or building: a sketch of the way through
 * (the zone map only shows the surface) and its numbered lines, numbered as
 * in the walk's full step-by-step list. Hover, focus or tap a line to pick
 * it out on the sketch.
 */
export default function InsideSketch({ run, destination }: InsideSketchProps) {
  const [highlight, setHighlight] = useState<number | null>(null);
  const { title, startLabel, endLabel, first, label } = insideSketchText(run, destination);

  return (
    <details open className="space-y-2 text-sm">
      <summary className="cursor-pointer font-medium">
        {title} · {formatYards(run.yards)}
        {insideClimbText(run.climb)}
      </summary>
      <div className="mt-2 space-y-2">
        <RouteSketch
          ground={run.ground}
          path={run.path}
          highlight={highlight === null ? null : run.steps[highlight].points}
          startLabel={startLabel}
          endLabel={endLabel}
          marks={run.steps.map((s, i) => ({ number: first + i, at: s.points[0] }))}
          label={label}
        />
        <ol start={first} className="list-decimal space-y-1 pl-5" onMouseLeave={() => setHighlight(null)}>
          {run.steps.map((step, i) => (
            <li key={`${i}-${step.text}`}>
              <button
                type="button"
                aria-pressed={highlight === i}
                onMouseEnter={() => setHighlight(i)}
                onFocus={() => setHighlight(i)}
                onBlur={() => setHighlight(null)}
                onClick={() => setHighlight(i)}
                className={clsx(
                  "min-h-[44px] w-full rounded px-1 text-left sm:min-h-0",
                  highlight === i && "bg-muted",
                )}
              >
                {step.text}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </details>
  );
}
