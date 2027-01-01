"""Command list printed by ``python -m app.cli --help`` and on an unknown command."""

COMMAND_HELP_LINES: tuple[str, ...] = (
    "  load-fixtures          — load game taxonomy fixtures into the database",
    "  import-lineups [pack]  — seed the public library from a published pack (after load-fixtures)",
    "  import-wow-captures [pack] — mirror the World Map capture pack into the database",
    "  export-wow-captures [pack] — write stored World Map captures to the pack (local)",
    "  refresh-wow-prices     — pull WoW Forever US auction-house prices now",
    "  wow-house-prices <item id> — one item in every auction house (to map a server)",
    "  record-wow-server-status — record WoW Forever server status changes now",
    "  backfill-clips         — generate clips for accepted lineups missing one",
    "  backfill-technique     — name throw-technique for accepted lineups missing one",
    "  backfill-landing-clips — generate landing clips for accepted lineups missing one",
    "  backfill-micro-clips   — generate stand + aim micro-clips for accepted lineups missing one",
    "  backfill-posters       — generate stand + landing poster stills for accepted lineups missing one",
    "  widen-source           — replace tight=wide pairs with a wider trim-editor source",
    "  backfill-ingestion-ledger [--dry-run]  (authoring database only)",
    "                         — adopt videos the sync half-ingested before the ledger, so the next sync finishes them",
    "  reset-ingestion-chapter <video id> [chapter start seconds]",
    "                         — retry a video's abandoned chapter(s) on the next sync",
    "  sweep-abandoned-frames [--delete]",
    "                         — list, or with --delete remove, the storage objects abandoned chapters left (run in the api container)",
    "  discord-register-commands [--guild GUILD_ID]",
    "                         — register slash commands with Discord (no-op when DISCORD_ENABLED=false)",
    "  discord-sync-emojis [--dry-run]",
    "                         — upload the raid bot's icons (no-op when DISCORD_ENABLED=false)",
    "  purge-wow-feature-submissions — apply WoW feature-request retention now (also runs daily)",
    "  seed-operator          — create the operator account from SEED_USER_* after it was deleted in the app",
)


def print_commands() -> None:
    print("Available commands:")
    for line in COMMAND_HELP_LINES:
        print(line)
