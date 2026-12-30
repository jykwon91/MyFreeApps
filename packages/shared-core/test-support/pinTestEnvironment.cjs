// Pins the locale and time zone the unit tests run in, so a machine set to German, or to a
// zone ahead of UTC, passes the same tests CI does. The formatters read the device's locale and
// zone, so without this every test that expects "Nov 1, 2026" or "1,200.00" depends on the host.
// Node reads the locale from these variables once, as a process starts, so this works for the
// test workers (vitest's, and jest's whenever it runs more than one file); a jest run in the
// same process as the command (`--runInBand`, or a single test file) keeps the machine's locale,
// and each app's testLocale.test.ts says so. Load it first from every vitest and jest config.
// TEST_TZ runs the same tests in another zone: TEST_TZ=Asia/Kolkata npx vitest run
process.env.LC_ALL = "en_US.UTF-8";
process.env.LANG = "en_US.UTF-8";
process.env.LANGUAGE = "en_US";
process.env.TZ = process.env.TEST_TZ ?? "UTC";
