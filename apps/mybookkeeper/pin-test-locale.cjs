// Pins the locale the unit tests format dates and numbers in. The formatters read the device's
// locale, so a machine set to German fails every test that expects "Nov 1, 2026" or "1,200.00".
// Node reads the locale from these variables once, as a process starts, so this works for the test
// workers (vitest's, and jest's whenever it runs more than one file); a jest run in the same
// process as the command (`--runInBand`, or a single test file) keeps the machine's locale, and
// testLocale.test.ts says so. Load it from each test config.
process.env.LC_ALL = "en_US.UTF-8";
process.env.LANG = "en_US.UTF-8";
process.env.LANGUAGE = "en_US";
