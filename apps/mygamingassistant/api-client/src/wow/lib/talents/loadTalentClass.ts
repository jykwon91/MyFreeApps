import type { WowClassId } from "../../data/classes";
import { CLASSIC_TALENT_FILES, FOREVER_TALENT_FILES } from "../../data/talents/talentFiles";
import { decodeTalentClass } from "./decodeTalentClass";
import type { TalentClassData } from "../../types/talents/talentClassData";

const cache = new Map<WowClassId, Promise<TalentClassData>>();

/** One class's talent data, loaded once per page visit; a failed load is forgotten so a retry fetches again. */
export function loadTalentClass(classId: WowClassId): Promise<TalentClassData> {
  const cached = cache.get(classId);
  if (cached) return cached;
  const forever = FOREVER_TALENT_FILES[`./${classId}.json`];
  const classic = CLASSIC_TALENT_FILES[`./classic/${classId}.json`];
  if (!forever || !classic) return Promise.reject(new Error(`no talent data for ${classId}`));
  const loading = Promise.all([forever(), classic()]).then(([file, classicFile]) =>
    decodeTalentClass(classId, file, classicFile),
  );
  cache.set(classId, loading);
  loading.catch(() => cache.delete(classId));
  return loading;
}
