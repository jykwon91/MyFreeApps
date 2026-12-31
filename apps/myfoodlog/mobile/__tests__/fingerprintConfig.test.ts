type FingerprintConfig = { extraSources: unknown[] };

/** The config as it loads when the targets folder exists (or doesn't); only this module sees the fake `fs`. */
function load(targetsExist: boolean): FingerprintConfig {
  let config: FingerprintConfig = { extraSources: [] };
  jest.isolateModules(() => {
    jest.doMock("node:fs", () => ({ existsSync: () => targetsExist }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- a CommonJS config, loaded fresh per case
    config = require("../fingerprint.config.js") as FingerprintConfig;
  });
  return config;
}

describe("the native fingerprint config", () => {
  it("hashes the targets folder once it exists, so a target change needs a new binary", () => {
    expect(load(true).extraSources).toEqual([{ type: "dir", filePath: "targets", reasons: ["appleTargets"] }]);
  });

  it("leaves it out while there is no such folder, which fingerprinting can't hash", () => {
    expect(load(false).extraSources).toEqual([]);
  });
});
