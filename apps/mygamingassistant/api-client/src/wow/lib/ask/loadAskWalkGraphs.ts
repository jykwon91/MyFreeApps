import { ASK_WALK_DEADLINE_MS } from "../../data/ask/askWalkDeadline";
import { withDeadline } from "../withDeadline";
import { getWowPlatform } from "../platform/wowPlatform";
import { WALK_GRAPH_MAPS, loadWalkGraph } from "../../hooks/useWalkGraphs";
import type { WalkGraphs } from "../../worldMap/directions";
import type { WalkGraph } from "../../worldMap/walkGraph";

/**
 * The walk graphs a planned route may need, shared with the World Map's cache.
 * A graph that won't load is left out: its walks fall back to straight lines,
 * as the World Map's do, rather than failing the answer. So is one that isn't there within the deadline: a file not kept yet
 * downloads in the background for next time, and the answer doesn't wait on it. An app that doesn't carry the graphs
 * says so with `dataFiles.walkGraph === null` and gets straight lines for every route.
 */
export async function loadAskWalkGraphs(continents: readonly number[], deadlineMs: number = ASK_WALK_DEADLINE_MS): Promise<WalkGraphs> {
  if (getWowPlatform().dataFiles.walkGraph === null) return new Map();
  const wanted = [...new Set(continents)].filter((id) => WALK_GRAPH_MAPS.has(id));
  const loaded = await Promise.all(wanted.map((id) => withDeadline(loadWalkGraph(id), deadlineMs)));
  const graphs = new Map<number, WalkGraph>();
  for (const graph of loaded) {
    if (graph) graphs.set(graph.mapId, graph);
  }
  return graphs;
}
