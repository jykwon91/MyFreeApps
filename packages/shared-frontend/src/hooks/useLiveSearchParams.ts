import { useCallback } from "react";
import { useNavigate, useSearchParams, type NavigateOptions } from "react-router-dom";
import { useLiveLocation } from "./useLiveLocation";

type ParamsUpdate = (prev: URLSearchParams) => URLSearchParams;
type SetLiveSearchParams = (update: ParamsUpdate, options?: NavigateOptions) => void;

/**
 * `useSearchParams`, but each update starts from the newest query — including one any hook on the
 * page just asked for (see `useLiveLocation`). React Router hands a functional update the params of the
 * last committed render, so a second change made before that render commits (set a destination, then at
 * once your position) would start from the old query and silently drop the first.
 */
export function useLiveSearchParams(): [URLSearchParams, SetLiveSearchParams] {
  const [params] = useSearchParams();
  const readLocation = useLiveLocation();
  const navigate = useNavigate();
  const setParams = useCallback<SetLiveSearchParams>(
    (update, options) => navigate(`?${update(new URLSearchParams(readLocation().search)).toString()}`, options),
    [navigate, readLocation],
  );
  return [params, setParams];
}
