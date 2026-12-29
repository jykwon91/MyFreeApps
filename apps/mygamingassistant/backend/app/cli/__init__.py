"""CLI entry point for MyGamingAssistant backend.

Usage:
    python -m app.cli load-fixtures
    python -m app.cli import-lineups [pack.json]
    python -m app.cli import-wow-captures [pack.json]
    python -m app.cli export-wow-captures [pack.json]
    python -m app.cli refresh-wow-prices
    python -m app.cli wow-house-prices <item id>
    python -m app.cli record-wow-server-status
    python -m app.cli backfill-clips
    python -m app.cli backfill-technique
    python -m app.cli backfill-landing-clips
    python -m app.cli backfill-micro-clips
    python -m app.cli backfill-posters
    python -m app.cli widen-source
    python -m app.cli discord-register-commands [--guild GUILD_ID]
    python -m app.cli discord-sync-emojis [--dry-run]
    python -m app.cli purge-wow-feature-submissions
"""
import asyncio
import sys
from pathlib import Path

from app.cli.backfill_ingestion_ledger import run_backfill_ingestion_ledger
from app.cli.reset_ingestion_chapter import run_reset_ingestion_chapter
from app.services.wow.feature_requests.feature_retention_service import purge_feature_request_data
from app.services.wow.prices.house_price_survey import survey_item
from app.services.wow.prices.price_fetch_error import PriceFetchError
from app.services.wow.server_status.record_outcome import OUTCOME_FAILED as STATUS_OUTCOME_FAILED
from app.services.wow.server_status.server_status_history_service import record_all as record_server_status


async def _run_backfill_clips() -> int:
    """Generate clips for accepted lineups missing one. Returns an exit code.

    Idempotent — safe to re-run; only lineups with ``clip_url IS NULL`` are
    touched. A non-zero exit signals at least one hard failure so the
    operator notices (re-running retries them — they are not fatal).
    """
    from app.db.session import AsyncSessionLocal
    from app.services.ingestion.clip_backfill import backfill_clips

    async with AsyncSessionLocal() as db:
        stats = await backfill_clips(db)

    print(stats.summary())
    if stats.errors:
        print(f"  {len(stats.errors)} issue(s):")
        for err in stats.errors:
            print(f"   - {err}")
    # Re-runnable: failures retry next run, so a non-zero exit is advisory.
    return 1 if stats.failed else 0


async def _run_backfill_technique() -> int:
    """Name throw-technique for accepted lineups missing one. Exit code.

    Idempotent — safe to re-run; only lineups with ``technique IS NULL`` are
    touched. Independent of ``backfill-clips`` (separate NULL column). A
    non-zero exit signals at least one hard failure so the operator notices
    (re-running retries them — they are not fatal).
    """
    from app.db.session import AsyncSessionLocal
    from app.services.ingestion.technique_backfill import backfill_technique

    async with AsyncSessionLocal() as db:
        stats = await backfill_technique(db)

    print(stats.summary())
    if stats.errors:
        print(f"  {len(stats.errors)} issue(s):")
        for err in stats.errors:
            print(f"   - {err}")
    # Re-runnable: failures retry next run, so a non-zero exit is advisory.
    return 1 if stats.failed else 0


async def _run_backfill_landing_clips() -> int:
    """Generate landing clips for accepted lineups missing one. Exit code.

    Idempotent — safe to re-run; only lineups with ``landing_clip_url IS
    NULL`` are touched. Independent of ``backfill-clips`` and
    ``backfill-technique`` (separate NULL column). A non-zero exit signals
    at least one hard failure so the operator notices (re-running retries
    them — they are not fatal).
    """
    from app.db.session import AsyncSessionLocal
    from app.services.ingestion.landing_clip_backfill import (
        backfill_landing_clips,
    )

    async with AsyncSessionLocal() as db:
        stats = await backfill_landing_clips(db)

    print(stats.summary())
    if stats.errors:
        print(f"  {len(stats.errors)} issue(s):")
        for err in stats.errors:
            print(f"   - {err}")
    # Re-runnable: failures retry next run, so a non-zero exit is advisory.
    return 1 if stats.failed else 0


async def _run_widen_source() -> int:
    """Widen the trim-editor source for lineups still on the legacy posture
    (``*_url_original`` equals the tight ``*_url``). Exit code.

    Idempotent — safe to re-run; only panes whose tight still equals their
    wide are touched. Independent of the other backfills (separate columns,
    separate work set). A non-zero exit signals at least one hard failure
    so the operator notices (re-running retries them — they are not fatal).
    """
    from app.db.session import AsyncSessionLocal
    from app.services.ingestion.widen_source_backfill import (
        backfill_widen_source,
    )

    async with AsyncSessionLocal() as db:
        stats = await backfill_widen_source(db)

    print(stats.summary())
    if stats.errors:
        print(f"  {len(stats.errors)} issue(s):")
        for err in stats.errors:
            print(f"   - {err}")
    # Re-runnable: failures retry next run, so a non-zero exit is advisory.
    return 1 if stats.failed else 0


async def _run_backfill_micro_clips() -> int:
    """Generate stand + aim micro-clips for accepted lineups missing one.
    Returns an exit code.

    Idempotent — safe to re-run; only lineups with at least one of
    ``stand_clip_url`` / ``aim_clip_url`` NULL are touched. Independent of
    ``backfill-clips`` / ``backfill-landing-clips`` (separate NULL columns).
    A non-zero exit signals at least one hard failure on either side so the
    operator notices (re-running retries them — they are not fatal).
    """
    from app.db.session import AsyncSessionLocal
    from app.services.ingestion.micro_clip_backfill import (
        backfill_micro_clips,
    )

    async with AsyncSessionLocal() as db:
        stats = await backfill_micro_clips(db)

    print(stats.summary())
    if stats.errors:
        print(f"  {len(stats.errors)} issue(s):")
        for err in stats.errors:
            print(f"   - {err}")
    # Re-runnable: failures retry next run, so a non-zero exit is advisory.
    return 1 if stats.failed else 0


async def _run_backfill_posters() -> int:
    """Generate STAND + LANDING poster stills for accepted lineups missing one.
    Returns an exit code.

    Idempotent — safe to re-run; only lineups that have a clip but whose
    screenshot column isn't yet a ``*-poster.webp`` key are touched.
    Independent of the clip backfills (posters derive from already-uploaded
    clips — no video is re-fetched). A non-zero exit signals at least one hard
    failure on either side so the operator notices (re-running retries them —
    they are not fatal).
    """
    from app.db.session import AsyncSessionLocal
    from app.services.ingestion.poster_backfill import backfill_posters

    async with AsyncSessionLocal() as db:
        stats = await backfill_posters(db)

    print(stats.summary())
    if stats.errors:
        print(f"  {len(stats.errors)} issue(s):")
        for err in stats.errors:
            print(f"   - {err}")
    # Re-runnable: failures retry next run, so a non-zero exit is advisory.
    return 1 if stats.failed else 0


def _run_discord_register_commands() -> int:
    """Register MGA slash commands with Discord.  Returns an exit code.

    Parses an optional ``--guild GUILD_ID`` flag from sys.argv.  When a guild
    ID is provided (or settings.discord_dev_guild_id is set) the commands are
    registered as guild commands (instant propagation, <1s).  Otherwise they
    are registered as global commands (~1h propagation).

    The global overwrite keeps the Activity's ``PRIMARY_ENTRY_POINT`` launch
    command when one exists (Discord creates it when Activities is enabled and
    rejects any bulk overwrite that omits it); it never creates one.

    No-op with a clear message when DISCORD_ENABLED=false so a post-deploy
    step before the operator has configured Discord does not break the deploy.
    A Discord API rejection prints status + error code and exits 1.

    Usage (in-container):
        python -m app.cli discord-register-commands
        python -m app.cli discord-register-commands --guild 1234567890
    """
    from app.core.config import settings
    from app.services.discord.commands_spec import ALL_COMMANDS
    from platform_shared.services.discord.client import DiscordApiError, DiscordRestClient
    from platform_shared.services.discord.commands import (
        ENTRY_POINT_REMOVAL_REJECTED,
        is_entry_point_command,
        overwrite_global_commands_preserving_entry_point,
    )

    if not settings.discord_enabled:
        print(
            "DISCORD_ENABLED=false — skipping command registration. "
            "Set DISCORD_ENABLED=true and the required DISCORD_* vars to activate."
        )
        return 0  # non-fatal: post-deploy must not break an unconfigured app

    # Validate required settings before attempting the API call.
    missing = [
        name
        for name, val in [
            ("DISCORD_APPLICATION_ID", settings.discord_application_id),
            ("DISCORD_BOT_TOKEN", settings.discord_bot_token),
        ]
        if not val
    ]
    if missing:
        print(
            f"discord-register-commands: DISCORD_ENABLED=true but the following "
            f"required vars are not set: {', '.join(missing)}. "
            "Set them in apps/mygamingassistant/backend/.env.docker."
        )
        return 1

    # Parse --guild flag from remaining argv (after the command name).
    guild_id: str = settings.discord_dev_guild_id
    args = sys.argv[2:]
    idx = 0
    while idx < len(args):
        if args[idx] == "--guild" and idx + 1 < len(args):
            guild_id = args[idx + 1]
            idx += 2
        else:
            print(f"discord-register-commands: unknown argument {args[idx]!r}")
            return 1

    async def _register() -> list[dict]:
        async with DiscordRestClient(settings.discord_bot_token) as client:
            if guild_id:
                print(
                    f"Registering {len(ALL_COMMANDS)} command(s) to guild {guild_id} "
                    "(instant propagation)..."
                )
                return await client.bulk_overwrite_guild_commands(
                    settings.discord_application_id, guild_id, ALL_COMMANDS
                )
            print(
                f"Registering {len(ALL_COMMANDS)} command(s) globally "
                "(may take up to ~1h to propagate)..."
            )
            return await overwrite_global_commands_preserving_entry_point(
                client, settings.discord_application_id, ALL_COMMANDS
            )

    try:
        registered = asyncio.run(_register())
    except DiscordApiError as exc:
        print(
            f"discord-register-commands: Discord rejected the request "
            f"(status={exc.status} code={exc.code}): {exc.message}"
        )
        if exc.code == ENTRY_POINT_REMOVAL_REJECTED:
            print(
                "  The overwrite would have removed the Activity's entry-point "
                "(Launch) command — Activities was likely enabled mid-run. Re-run "
                "this command; it re-reads the registered commands first."
            )
        return 1
    for cmd in registered:
        kept = " — Activity entry point, kept" if is_entry_point_command(cmd) else ""
        print(f"  /{cmd.get('name')} (id={cmd.get('id')}){kept}")
    print(f"Done — {len(registered)} command(s) registered.")
    return 0


def _run_discord_sync_emojis() -> int:
    """Upload the raid bot's icons as Discord application emojis.  Exit code.

    Uploads every PNG in ``backend/data/discord_emojis`` whose current art is
    not on Discord yet — the emoji name carries a hash of the image, so
    changed art uploads as a new version — and prunes versions older than the
    previous one.  Idempotent: a deploy with no art changes uploads nothing.

    ``--dry-run`` prints the plan without writing.  No-op when
    DISCORD_ENABLED=false.  A failed listing prints status + code and exits 1;
    so does any refused upload or delete (the rest still sync).

    Usage (in-container):
        python -m app.cli discord-sync-emojis
        python -m app.cli discord-sync-emojis --dry-run
    """
    from app.core.config import settings
    from app.services.discord.emojis import EMOJI_DIR
    from platform_shared.services.discord import load_assets, sync_application_emojis
    from platform_shared.services.discord.client import DiscordApiError, DiscordRestClient

    if not settings.discord_enabled:
        print(
            "DISCORD_ENABLED=false — skipping emoji sync. "
            "Set DISCORD_ENABLED=true and the required DISCORD_* vars to activate."
        )
        return 0  # non-fatal: post-deploy must not break an unconfigured app

    missing = [
        name
        for name, val in [
            ("DISCORD_APPLICATION_ID", settings.discord_application_id),
            ("DISCORD_BOT_TOKEN", settings.discord_bot_token),
        ]
        if not val
    ]
    if missing:
        print(
            f"discord-sync-emojis: DISCORD_ENABLED=true but the following "
            f"required vars are not set: {', '.join(missing)}. "
            "Set them in apps/mygamingassistant/backend/.env.docker."
        )
        return 1

    args = sys.argv[2:]
    if args not in ([], ["--dry-run"]):
        print(f"discord-sync-emojis: unknown argument(s) {' '.join(args)!r}")
        return 1
    dry_run = args == ["--dry-run"]

    assets = load_assets(EMOJI_DIR)

    async def _sync():
        async with DiscordRestClient(settings.discord_bot_token) as client:
            return await sync_application_emojis(
                client, settings.discord_application_id, assets, dry_run=dry_run
            )

    try:
        report = asyncio.run(_sync())
    except DiscordApiError as exc:
        print(
            f"discord-sync-emojis: Discord rejected the emoji listing "
            f"(status={exc.status} code={exc.code}): {exc.message}"
        )
        return 1

    verb = "would upload" if dry_run else "uploaded"
    for name in report.uploaded:
        print(f"  {verb} {name}")
    for name in report.pruned:
        print(f"  {'would prune' if dry_run else 'pruned'} {name}")
    for name, reason in report.failed:
        print(f"  FAILED {name}: {reason}")
    print(
        f"{'Dry run' if dry_run else 'Done'} — {len(assets)} icon(s): "
        f"{len(report.uploaded)} {verb}, {len(report.unchanged)} already current, "
        f"{len(report.pruned)} old version(s) {'to prune' if dry_run else 'pruned'}, "
        f"{len(report.failed)} failed."
    )
    return 0 if report.ok else 1


async def _run_refresh_wow_prices() -> int:
    """Pull WoW Forever US auction-house prices from Blizzard now, per mapped house (the scheduler does it every few hours)."""
    from app.services.wow.prices.feed_refresh import OUTCOME_FAILED
    from app.services.wow.prices.price_refresh_service import refresh_all

    outcomes = await refresh_all()
    for o in outcomes:
        print(f"  {o.label}: {o.outcome} — {o.item_count} items")
    if not outcomes:
        print("Nothing refreshed — run load-fixtures first.")
        return 1
    return 1 if any(o.outcome == OUTCOME_FAILED for o in outcomes) else 0


async def _run_wow_house_prices(item_id: int) -> int:
    """One item in every Blizzard auction house — compare with an in-game price to map a server."""
    try:
        quotes = await survey_item(item_id)
    except PriceFetchError as exc:
        print(f"wow-house-prices: Blizzard refused: {exc.summary()}")
        return 1
    for q in quotes:
        where = f"house {q.house_id} {q.faction:<8} {q.server or 'unmapped':<9}"
        if q.error:
            print(f"  {where} could not be read: {q.error}")
        elif q.price is None:
            print(f"  {where} none listed")
        else:
            p = q.price
            print(f"  {where} cheapest {p.min_buyout / 100:.2f}s  market {p.market_value / 100:.2f}s  "
                  f"{p.quantity} in {p.listing_count} auctions")
    return 0


async def _run_record_wow_server_status() -> int:
    """Record WoW Forever server status now (the scheduler does it every 5 minutes)."""
    outcomes = await record_server_status()
    for o in outcomes:
        print(f"  {o.region}: {o.outcome} — {o.written} rows" + (f" ({o.error})" if o.error else ""))
    return 1 if any(o.outcome == STATUS_OUTCOME_FAILED for o in outcomes) else 0


def main() -> None:
    command = sys.argv[1] if len(sys.argv) > 1 else ""

    if command == "load-fixtures":
        from app.services.game.fixture_loader import load_fixtures_standalone
        asyncio.run(load_fixtures_standalone())
        print("Fixtures loaded successfully.")
    elif command == "import-lineups":
        # Seeds the public read-only library from the image-baked pack
        # (apps/.../backend/data/lineup_library.json → /app/data/...). Run
        # AFTER load-fixtures (it resolves the pack's game/map/zone/utility
        # slugs against the seeded taxonomy). Optional path arg overrides the
        # baked default. See app/services/game/lineup_importer.py.
        from app.services.game.lineup_importer import import_lineups_standalone
        pack_path = sys.argv[2] if len(sys.argv) > 2 else None
        stats = asyncio.run(import_lineups_standalone(pack_path))
        print(stats.summary())
    elif command == "import-wow-captures":
        # Mirrors the World Map capture pack (backend/data/wow_map_captures.json)
        # into the database — the serve-only prod half of the capture flow.
        from app.services.wow.map_capture_service import import_pack
        pack_path = Path(sys.argv[2]) if len(sys.argv) > 2 else None
        print(asyncio.run(import_pack(pack_path)).summary())
    elif command == "export-wow-captures":
        # Local: write every stored capture to the pack, then commit it.
        from app.services.wow.map_capture_service import export_pack
        pack_path = Path(sys.argv[2]) if len(sys.argv) > 2 else None
        print(f"Wrote {asyncio.run(export_pack(pack_path))} World Map capture(s) to the pack.")
    elif command == "refresh-wow-prices":
        sys.exit(asyncio.run(_run_refresh_wow_prices()))
    elif command == "wow-house-prices" and len(sys.argv) > 2 and sys.argv[2].isdigit():
        sys.exit(asyncio.run(_run_wow_house_prices(int(sys.argv[2]))))
    elif command == "record-wow-server-status":
        sys.exit(asyncio.run(_run_record_wow_server_status()))
    elif command == "backfill-clips":
        sys.exit(asyncio.run(_run_backfill_clips()))
    elif command == "backfill-technique":
        sys.exit(asyncio.run(_run_backfill_technique()))
    elif command == "backfill-landing-clips":
        sys.exit(asyncio.run(_run_backfill_landing_clips()))
    elif command == "backfill-micro-clips":
        sys.exit(asyncio.run(_run_backfill_micro_clips()))
    elif command == "backfill-posters":
        sys.exit(asyncio.run(_run_backfill_posters()))
    elif command == "widen-source":
        sys.exit(asyncio.run(_run_widen_source()))
    elif command == "backfill-ingestion-ledger" and sys.argv[2:] in ([], ["--dry-run"]):
        sys.exit(asyncio.run(run_backfill_ingestion_ledger(dry_run=bool(sys.argv[2:]))))
    elif command == "reset-ingestion-chapter" and len(sys.argv) in (3, 4) and (len(sys.argv) == 3 or (sys.argv[3].isdecimal() and sys.argv[3].isascii())):
        sys.exit(asyncio.run(run_reset_ingestion_chapter(sys.argv[2], int(sys.argv[3]) if len(sys.argv) == 4 else None)))
    elif command == "discord-register-commands":
        sys.exit(_run_discord_register_commands())
    elif command == "discord-sync-emojis":
        sys.exit(_run_discord_sync_emojis())
    elif command == "purge-wow-feature-submissions":
        # Same retention pass the scheduler runs daily (see feature_retention_service).
        print(asyncio.run(purge_feature_request_data()))
    else:
        print(f"Unknown command: {command!r}")
        print("Available commands:")
        print("  load-fixtures          — load game taxonomy fixtures into the database")
        print("  import-lineups [pack]  — seed the public library from a published pack (after load-fixtures)")
        print("  import-wow-captures [pack] — mirror the World Map capture pack into the database")
        print("  export-wow-captures [pack] — write stored World Map captures to the pack (local)")
        print("  refresh-wow-prices     — pull WoW Forever US auction-house prices now")
        print("  wow-house-prices <item id> — one item in every auction house (to map a server)")
        print("  record-wow-server-status — record WoW Forever server status changes now")
        print("  backfill-clips         — generate clips for accepted lineups missing one")
        print("  backfill-technique     — name throw-technique for accepted lineups missing one")
        print("  backfill-landing-clips — generate landing clips for accepted lineups missing one")
        print("  backfill-micro-clips   — generate stand + aim micro-clips for accepted lineups missing one")
        print("  backfill-posters       — generate stand + landing poster stills for accepted lineups missing one")
        print("  widen-source           — replace tight=wide pairs with a wider trim-editor source")
        print("  backfill-ingestion-ledger [--dry-run]  (authoring database only)")
        print("                         — adopt videos the sync half-ingested before the ledger, so the next sync finishes them")
        print("  reset-ingestion-chapter <video id> [chapter start seconds]")
        print("                         — retry a video's abandoned chapter(s) on the next sync")
        print("  discord-register-commands [--guild GUILD_ID]")
        print("                         — register slash commands with Discord (no-op when DISCORD_ENABLED=false)")
        print("  discord-sync-emojis [--dry-run]")
        print("                         — upload the raid bot's icons (no-op when DISCORD_ENABLED=false)")
        print("  purge-wow-feature-submissions — apply WoW feature-request retention now (also runs daily)")
        sys.exit(1)


if __name__ == "__main__":
    main()
