import { TALENT_TREE_PARAM } from "../constants/wowTalents";

/** The tree a `?tree=` names (0 to `count` - 1), or null for none or one this class doesn't have. */
export function readTreeParam(params: URLSearchParams, count: number): number | null {
  const raw = params.get(TALENT_TREE_PARAM);
  if (raw === null || !/^\d$/.test(raw)) return null;
  const tree = Number(raw);
  return tree < count ? tree : null;
}

/** `params` with the tree the tabs are on. */
export function writeTreeParam(params: URLSearchParams, tree: number): URLSearchParams {
  const next = new URLSearchParams(params);
  next.set(TALENT_TREE_PARAM, String(tree));
  return next;
}
