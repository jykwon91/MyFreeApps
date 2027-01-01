/** Made-up SavedVariables files in the shape the game writes, with nobody's data. Never commit a real one. */
export const TEST_CHARACTER = "Test Character 1";

export const SYNDICATOR_FILE = `
SYNDICATOR_DATA = {
["Characters"] = {
["Test Character 1-Test Realm"] = {
["details"] = { ["character"] = "Test Character 1" },
["bags"] = {
{ { ["itemID"] = 14342, ["itemCount"] = 3 }, {}, { ["itemID"] = 100, ["itemCount"] = 1, ["isBound"] = true }, -- [3]
}, },
["bank"] = {},
["bankTabs"] = { { ["slots"] = { { ["itemID"] = 14342, ["itemCount"] = 2 } } } },
["mail"] = { { ["itemID"] = 100, ["itemCount"] = 1 } },
["auctions"] = { { ["itemID"] = 14342, ["itemCount"] = 5 } },
},
},
}
`;

export const PROFESSIONS_FILE = `
MGAProfessionsSettings = {
["known"] = { [18560] = true, [1] = false },
["cooldowns"] = { ["Player-1"] = { ["name"] = "Test Character 1", ["spells"] = { [18560] = { ["readyAt"] = 200, ["seenAt"] = 100 } } } },
}
`;
