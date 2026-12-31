// The shared config gives this app its own Metro cache directory (never shared with another checkout)
// on top of Expo's defaults, which already add the npm workspace root. See packages/shared-mobile/metro.js.
module.exports = require("@platform/mobile/metro")(__dirname);
