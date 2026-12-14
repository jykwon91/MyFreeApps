"""The WoW sim export (GET /wow/sim-export/members)."""

# The game's level cap: only a finished character is worth simulating.
SIM_LEVEL = 60
# The shortest SIM_EXPORT_TOKEN the app will boot with; anything shorter is guessable.
SIM_EXPORT_TOKEN_MIN_LENGTH = 32

SIM_REASON_NO_SHEET = "no_sheet"
SIM_REASON_SHEET_UNREADABLE = "sheet_unreadable"
