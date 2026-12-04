/**
 * The WoW code the website and the phone share (`@mygamingassistant/api-client/wow/…`) resolves and
 * loads here too, with its data files. (Metro turns the loaders' `import()` into a lazy require; Jest
 * runs without it, so the data file is read directly.)
 */
import { wowServerStatusApi } from "@mygamingassistant/api-client/wow/api/wowServerStatusApi";
import druidTalents from "@mygamingassistant/api-client/wow/data/talents/druid.json";
import { FOREVER_TALENT_FILES } from "@mygamingassistant/api-client/wow/data/talents/talentFiles";
import { baseApi } from "@platform/core/store/baseApi";

describe("the shared WoW code on the phone", () => {
  it("resolves a representative loader and the data file it names", () => {
    expect(FOREVER_TALENT_FILES["./druid.json"]).toBeInstanceOf(Function);
    expect(druidTalents.trees.length).toBeGreaterThan(0);
  });

  it("adds its endpoints to the API the phone app already uses", () => {
    expect(wowServerStatusApi.reducerPath).toBe(baseApi.reducerPath);
  });
});
