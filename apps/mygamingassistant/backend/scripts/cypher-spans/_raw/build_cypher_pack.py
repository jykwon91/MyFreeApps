"""Turn an mga-lineup-localize-multi run into a spans pack.

Usage:
    python build_cypher_pack.py <workflow-output.json> <map_slug> <out.json> [note]
                                [--video <youtube_id>] [--agent <slug>]
                                [--author <channel name>] [--allow-unmapped]

Callouts that no table maps are listed by name and the run FAILS (non-zero exit,
no pack written): each one would drop its row (UNMAPPED_ZONE), so a re-run would
quietly ship fewer rows. Silently defaulting an unmapped callout to a site is how
a lineup ships under the wrong zone, so the fix is to add the callout to
scripts/callouts_<map>.py, never to guess at runtime. --allow-unmapped writes the
pack anyway, without the rows it could not place, when that is what you want.

--video is REQUIRED whenever the run is not the default source. video_id is the
join key ingest_agent.py uses to find the mp4, so a pack carrying the wrong one
recuts every clip from the wrong video -- silently, since the clips still cut.
This used to be a module constant you hand-edited per source, which is the same
bug waiting for whoever forgets.
"""
import json
import math
import os
import re
import sys
from collections import Counter

# The project-wide callout tables (scripts/callouts_<map>.py, aggregated by
# lineup_callout_tables.py). This builder lives two directories down from scripts/,
# and is run from the backend cwd like every other pipeline script, so add scripts/
# explicitly rather than relying on sys.path[0].
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
from lineup_callout_tables import CALLOUTS_BY_MAP  # noqa: E402

# This file's own directory is sys.path[0] when it runs as a script, but not when it is imported.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack_rejected_callouts import REJECTED_CALLOUTS

DEFAULT_VIDEO = "UsfCu5uL3Qs"

# Per-agent facts. The expensive, reusable asset in this file is the per-MAP
# callout tables below -- they are map-keyed, not agent-keyed, so a second agent
# on a map already covered reuses them for free. Only these three things
# actually differ per agent, so they live here rather than in a forked copy of
# the whole builder.
#
# `placed` decides the BEAT COUNT (3 vs 4). Getting it wrong either fabricates a
# THROW that never happened or drops a real one, so it is checked against the
# app fixture's `placement` column, not guessed from the ability's name.
AGENTS = {
    "cypher": {
        # video_id -> creator. The creator is a fact about the SOURCE, never about
        # the agent: a second source for the same agent used to inherit the first
        # creator's name silently, which is exactly the failure --video was added
        # to close. It had already shipped -- both Summit Cypher sources went live
        # credited to spawns, who made neither of them. An unrecognised video is a
        # hard failure; register it here or name the creator with --author.
        "sources": {
            "UsfCu5uL3Qs": "spawns",
            "y8XT-7jCBLA": "ItsFlameBTW",
            "6PbBfx6EuzM": "Season 1 Act 1 Gold Cypher",
            "mLtLqWULAqQ": "ItsFlameBTW",
            "oXi8SvpXrSw": "ItsFlameBTW",
            "AqbapzWItwU": "ItsFlameBTW",
        },
        "placed": {"trapwire", "spycam"},
        "short": {"spycam": "Cam", "trapwire": "Trip", "cyber-cage": "Cage"},
    },
    "killjoy": {
        "sources": {"llo9vOgRrFw": "SC Valorant Guides", "o1_qZPhJjRs": "Briiest", "U823N6M2UGM": "hoverboarD", "1FScWR9StjI": "Chiru", "liSWxxXao-I": "Briiest", "cvENl2ZCyWQ": "Chiru", "u2CM5Cra06o": "Reco", "Q-SIy8T-XHc": "Amirant", "Qoq6I433E-c": "Briiest", "Sa1JTXfaBFY": "Reco", "shvDHsAXn9g": "Reco", "MgMzBBl8TVg": "Chiru"},
        # Both are PLACED. Riot's own text is "FIRE to deploy a bot" for the
        # alarmbot -- it is deployed at a spot, not lobbed on an arc -- and the
        # app fixture's `placement` column agrees. Only nanoswarm is thrown.
        "placed": {"turret", "alarmbot"},
        "short": {"turret": "Turret", "alarmbot": "Bot", "nanoswarm": "Nano"},
    },
    "viper": {
        "sources": {"XfRvdsxx1P8": "Frost LIVE", "X8erN-c1kyE": "CoachCow",
                    "KrlfJElQex4": "Locked", "LbcPQO_AdJI": "nAts",
                    "1IHb4QNlEBI": "Raion", "Y4EW7dlWmrM": "inuis!",
                    "hpN32V33POA": "Valomate | VALORANT Lineups App"},
        # None is placed: the toxic screen's THROW beat is its placement confirm.
        "placed": set(),
        "short": {"snake-bite": "Molly", "poison-cloud": "Orb", "toxic-screen": "Wall"},
    },
    "sova": {
        "sources": {"liTRXcUDWus": "Yolzy", "KKfmFMV-Yas": "Valomate | VALORANT Lineups App",
                    "K8b5qR-bTek": "maxWELL Lineup-Larry", "rfEYg_5YvoQ": "Yolzy"},
        # Both are fired from the bow (the fixture's recon / shock), so both keep a THROW.
        "placed": set(),
        "short": {"recon": "Recon", "shock": "Shock"},
    },
    "fade": {
        "sources": {"7N1Q4SFvaHE": "LNX", "5yqNa4HIq5Q": "Frost LIVE", "noBoH0o5vRY": "Yolzy",
                    "ftRFbSVJg3s": "Yolzy"},
        "placed": set(),
        "short": {"haunt": "Haunt", "seize": "Seize"},
    },
    "kay-o": {
        "sources": {"wJ7FwDO9VkA": "maxWELL Lineup-Larry", "zL9ZP3JjR5Q": "maxWELL Lineup-Larry"},
        # All three are hand-thrown, so all keep a THROW. NULL/cmd (ult) is out of scope.
        "placed": set(),
        "short": {"zero-point": "Knife", "flashdrive": "Flash", "fragment": "Frag"},
    },
    "brimstone": {
        "sources": {"Aj9czhyt7Tc": "HEHE XD"},
        # The incendiary is launched on an arc, so it keeps a THROW. Sky Smoke, Stim Beacon and
        # the ultimate are out of scope.
        "placed": set(),
        "short": {"brim-incendiary": "Molly"},
    },
    "phoenix": {
        "sources": {"suTAk5BOVnc": "NRG mada"},
        "placed": set(),
        "short": {"hot-hands": "Molly"},
    },
    # CS2 grenades belong to no agent: the "agent" is the game, and its pack says so in
    # game_slug so ingest_agent resolves the CS2 map, zones and utility types.
    "cs2": {
        "game": "cs2",
        "sources": {"zCVFwsUktls": "GettClutch", "dutDQFa4cxA": "GettClutch",
                    "x3DmUjLu0uk": "Tigerr", "fJ0TTHKJne0": "Tigerr",
                    "xEhS-AmIzIw": "NartOutHere", "5y43zuQjGSc": "Milosh0vskY",
                    "-kthqL2Rnc0": "GettClutch", "MJ-dtTYTUS8": "NartOutHere",
                    "mt0m8f39-f4": "Tigerr", "hPFae0bNUFk": "GettClutch",
                    "i9a8FcZ63Es": "Tigerr", "z2OtECDTxFI": "Tigerr",
                    "_PQZiwcdZt4": "GettClutch", "HY85NcZMrAg": "NartOutHere",
                    "m8-yvzJTB18": "GettClutch"},
        "placed": set(),
        "short": {"smoke": "Smoke", "flash": "Flash", "molotov": "Molly", "grenade": "HE"},
    },
}
DEFAULT_AGENT = "cypher"

# The Valorant maps that used to resolve through the retired hand-written table. Only these get the
# site-letter guard in zone(): CS2 and Abyss callouts such as "A Short", "B Apartments" or "B Banana"
# are letter + landmark names that legitimately resolve through a bare word, and keep doing so.
SITE_LETTER_GUARD_MAPS = frozenset({"ascent", "breeze", "haven", "lotus", "split", "summit", "sunset"})


# Set from AGENTS[...] by main(). PLACED/AB_SHORT keep the cypher values as their
# module-level default so an existing cypher invocation with no --agent behaves
# exactly as before; AUTHOR deliberately has none, because it is source-keyed and
# any stand-in here is the very value that shipped two Summit packs miscredited.
AUTHOR = None
PLACED = AGENTS[DEFAULT_AGENT]["placed"]
AB_SHORT = AGENTS[DEFAULT_AGENT]["short"]
GAME = "valorant"
ZONE_LABEL = {
    "a-site": "A Site", "b-site": "B Site", "c-site": "C Site",
    "a-main": "A Main", "b-main": "B Main", "c-main": "C Main",
    "a-short": "A Short", "b-short": "B Short", "a-lobby": "A Lobby",
    "b-lobby": "B Lobby", "c-lobby": "C Lobby", "garage": "Garage", "hookah": "Hookah",
    "showers": "Showers", "mid": "Mid", "market": "Market", "mail": "Mail",
    "t-spawn": "Attacker Spawn", "ct-spawn": "Defender Spawn",
}


def zone_label(slug):
    """A zone's display name. ZONE_LABEL speaks VALORANT ("Attacker Spawn"); a CS2 map's zones
    (banana, second-mid, ct-spawn) read as their own words, with the side letters upper-cased."""
    if GAME == "valorant" and slug in ZONE_LABEL:
        return ZONE_LABEL[slug]
    return " ".join(w.upper() if w in ("t", "ct") else w.capitalize() for w in slug.split("-"))


# Chapter-level narration ("And here's just all the trips...") describes the
# whole chapter, not the one placement it happened to be burned over. Using it
# as a title would name several different lineups the same thing.
GENERIC_PREFIXES = ("and here", "here's", "here is", "and now", "so here")


def clean_caption(cap):
    c = " ".join((cap or "").split()).strip(" .,;:-—")
    if not c:
        return ""
    if c.lower().startswith(GENERIC_PREFIXES):
        return ""
    for lead in ("Just ", "just "):
        if c.startswith(lead):
            c = c[len(lead):]
    return c


def drop_non_latin(s):
    """Strip runs of non-Latin script from a title fragment.

    Localizers transcribe in-game signage verbatim, so a landmark can arrive as
    "under the <CJK> / <CJK> poster". Accurate, but the title is read by an
    English-speaking operator, and it crashes a cp1252 console outright. Keep the
    landmark ("under the poster"), drop the glyphs. Latin-1 accents and the
    em-dash separator are below the cutoff and survive. A parenthetical holding
    such glyphs (a non-English client's "(readout 'B <CJK>')") goes whole: it
    only transcribes the callout the prose already names in English.
    """
    s = re.sub(r"\s*\([^()]*[^\x00-─][^()]*\)", "", s or "")
    kept = "".join(" " if ord(c) > 0x2500 else c for c in s)
    kept = kept.replace(" / ", " ")
    return " ".join(kept.split())


def technique_word(raw):
    """The leading technique word. Localizers sometimes hedge in prose ("standing (not certain:
    ...)"), which overflows lineup.technique (varchar 80) and fails the INSERT. The hedge
    already lives in the localizer's WEAKEST/NOTES, so only the word is kept."""
    m = re.match(r"\s*([a-z][a-z-]*)", str(raw or "").lower())
    return m.group(1) if m else "standing"


def short_desc(caption, what, limit=62):
    """A compact human descriptor: the creator's caption if usable, else the
    distinctive tail of the survey's prose (after the em-dash), never a
    mid-word truncation."""
    caption, what = drop_non_latin(caption), drop_non_latin(what)
    s = clean_caption(caption)
    if not s:
        w = " ".join((what or "").split())
        if "—" in w:
            w = w.split("—", 1)[1]
        for sep in (";", ". "):
            if sep in w:
                w = w.split(sep, 1)[0]
        s = w.strip(" .,;:-—")
    if len(s) <= limit:
        return s
    cut = s[:limit].rsplit(" ", 1)[0]
    return cut.rstrip(" .,;:-—")


def norm(s):
    n = (s or "").lower()
    for ch in "()[],.-/":
        n = n.replace(ch, " ")
    return " ".join(n.split())


def zone_table(map_slug):
    """The callout -> coarse-zone table for one map: scripts/callouts_<map>.py, nothing else.

    There is no second table. The builder once carried hand-written per-map tables that
    disagreed with these on ~40 callouts (a row's zone depended on which table it passed
    through); they are gone, so a pack is zoned exactly as the rest of the pipeline zones it.

    Fails loud on a map with no table: defaulting to another map's is how a lineup ships
    under a zone that does not exist on the map it was filmed on.
    """
    shared = CALLOUTS_BY_MAP.get(map_slug)
    if shared is None:
        raise SystemExit(
            f"ABORT - no callout table for map {map_slug!r}. Write scripts/callouts_{map_slug}.py "
            f"(derive it with callout_zones.py) and register it in lineup_callout_tables.py.")
    # The shared tables are ordered lists (longest-first for their own matcher); zone() below
    # picks the longest key itself, so order is not load-bearing here.
    return dict(shared)


def zone(raw, table, unmapped, site_letter_guard=False, rejected=()):
    # The localizer leads with the callout and follows with prose that names NEIGHBOURS ("Mid
    # Window (the ledge between Attacker Side Spawn and ...)"). Longest-key-wins over the whole
    # string lets the neighbour win, so the leading clause is read first and the rest only
    # breaks a miss.
    for part in (re.split(r"\s[-–—]\s|[(,;:]", raw or "")[0], raw):
        n = norm(part)
        if not n:
            continue
        if n in table:
            return table[n]
        # A name on the map's rejected list (pack_rejected_callouts.py) is never read through a shorter
        # row: it stays unmapped, so it is reported and fails the run instead of landing somewhere else.
        if n in rejected:
            continue
        # Site-letter guard (see SITE_LETTER_GUARD_MAPS). "a stairs" used to be read through the bare
        # "stairs" row and came back b-site: a bare word belongs to whichever site the table gave it.
        # The English article "a" is also a first token ("A ledge above Market"), so the guard fires
        # only when the first token is a site letter AND the whole remainder is exactly one bare key
        # of this table. Anything longer is read as before. A guarded name is left unmapped, which
        # the run reports and fails on (see main()).
        if site_letter_guard:
            letter, _, rest = n.partition(" ")
            if letter in ("a", "b", "c") and rest in table and " " not in rest:
                continue
        best = None
        for k, v in table.items():
            if (n.startswith(k + " ") or n.endswith(" " + k) or f" {k} " in f" {n} ") \
                    and (best is None or len(k) > best[0]):
                best = (len(k), v)
        if best:
            return best[1]
    if norm(raw):
        unmapped.append(raw)
    return None


def resolve_author(agent, video, stated):
    """The creator of THIS video, never whoever made the agent's first source.

    Resolution is source-keyed: a video in the agent's `sources` registry carries
    its creator with it, and anything else must be named on the command line. The
    failure mode this exists to stop is silent -- a pack built for a new source
    still validates, still ingests, and ships every row crediting the wrong
    person -- so an unknown video aborts rather than defaulting.
    """
    known = AGENTS[agent].get("sources", {})
    registered = known.get(video)
    if stated and registered and stated != registered:
        raise SystemExit(
            "ABORT - --author %r disagrees with the registered creator of %s (%r). "
            "One of them is wrong; check the video's channel before either ships."
            % (stated, video, registered))
    resolved = stated or registered
    if not resolved:
        raise SystemExit(
            "ABORT - no creator known for video %r under agent %r. Look up the "
            "channel name (https://www.youtube.com/oembed?url=https://www.youtube.com/"
            "watch?v=%s&format=json), then pass --author \"<channel>\" and add it to "
            "AGENTS[%r][\"sources\"] so the next run needs no flag."
            % (video, agent, video, agent))
    return resolved


def main():
    global AUTHOR, PLACED, AB_SHORT, GAME
    argv, video, agent, author = [], DEFAULT_VIDEO, DEFAULT_AGENT, None
    allow_unmapped = False
    rest = list(sys.argv[1:])
    while rest:
        a = rest.pop(0)
        if a == "--video":
            if not rest:
                raise SystemExit("ABORT - --video needs a value")
            video = rest.pop(0)
        elif a.startswith("--video="):
            video = a.split("=", 1)[1]
        elif a == "--agent":
            if not rest:
                raise SystemExit("ABORT - --agent needs a value")
            agent = rest.pop(0)
        elif a.startswith("--agent="):
            agent = a.split("=", 1)[1]
        elif a == "--allow-unmapped":
            allow_unmapped = True
        elif a == "--author":
            if not rest:
                raise SystemExit("ABORT - --author needs a value")
            author = rest.pop(0)
        elif a.startswith("--author="):
            author = a.split("=", 1)[1]
        else:
            argv.append(a)
    if agent not in AGENTS:
        raise SystemExit("ABORT - unknown --agent %r; known: %s"
                         % (agent, ", ".join(sorted(AGENTS))))
    AUTHOR = resolve_author(agent, video, author)
    PLACED = AGENTS[agent]["placed"]
    AB_SHORT = AGENTS[agent]["short"]
    GAME = AGENTS[agent].get("game", "valorant")
    if len(argv) < 3:
        raise SystemExit(__doc__)
    src, map_slug, out_path = argv[0], argv[1], argv[2]
    note = argv[3] if len(argv) > 3 else ""
    table = zone_table(map_slug)
    guard = map_slug in SITE_LETTER_GUARD_MAPS
    rejected = REJECTED_CALLOUTS.get(map_slug, {})

    raw = json.load(open(src, encoding="utf-8"))
    res = raw.get("result", raw)
    if isinstance(res, str):
        res = json.loads(res)
    results = res["results"]

    rows, excluded, unmapped, degenerate = [], [], [], []
    used_cs = set()
    for x in results:
        it = x["item"]
        # One run can span several maps (the survey walks the whole video), but
        # a pack is per-map. Skip other maps silently -- they are not failures.
        if (it.get("map") or map_slug) != map_slug:
            continue
        if x.get("status") != "GATE_PASSED":
            excluded.append((it.get("nn"), it.get("name"), x.get("status"),
                             (x.get("verdict") or {}).get("reason", "")[:120]))
            continue
        L = x["loc"]
        ability = L.get("ability") or it["ability"]
        placed = ability in PLACED

        events = ("stand", "aim", "landing") if placed else ("stand", "aim", "throw", "landing")
        if not placed and not L.get("throw"):
            excluded.append((it.get("nn"), it.get("name"), "THROWN_BUT_NO_THROW_SPAN", ""))
            continue
        spans = {}
        bad = False
        for ev in events:
            v = L.get(ev)
            if not v or not (float(v[1]) > float(v[0])):
                excluded.append((it.get("nn"), it.get("name"), f"BAD_SPAN_{ev}", str(v)))
                bad = True
                break
            spans[ev] = [round(float(v[0]), 2), round(float(v[1]), 2)]
        if bad:
            continue
        if placed and "throw" in spans:
            del spans["throw"]

        tgt = zone(L.get("target"), table, unmapped, guard, rejected)
        std = zone(L.get("stand_loc"), table, unmapped, guard, rejected)
        if not tgt or not std:
            excluded.append((it.get("nn"), it.get("name"), "UNMAPPED_ZONE",
                             f"target={L.get('target')!r} stand={L.get('stand_loc')!r}"))
            continue

        # cs = floor(STAND.start), unique per lineup within the video.
        cs = int(math.floor(spans["stand"][0]))
        while cs in used_cs:
            cs += 1
        used_cs.add(cs)

        # Anything but an explicit attacker/defender read is excluded, never defaulted: a
        # localizer that could not tell the side used to land on side_b (defender) silently.
        side_word = str(L.get("side", "")).strip().lower()
        # CS2 localizers may answer in the game's own terms: T attacks, CT defends.
        if side_word.startswith(("att", "terror")) or side_word in ("t", "t side", "t-side"):
            side = "side_a"
        elif side_word.startswith(("def", "ct", "counter")):
            side = "side_b"
        else:
            excluded.append((it.get("nn"), it.get("name"), "NO_SIDE", repr(L.get("side"))))
            continue
        if tgt == std:
            degenerate.append(cs)

        rows.append({
            "cs": cs,
            "_desc": short_desc(it.get("caption"), it.get("what")),
            "_key": (tgt, ability),
            "ability": ability,
            "technique": technique_word(L.get("technique")) if not placed else "standing",
            "target": tgt,
            "stand": std,
            "side": side,
            "spans": spans,
        })

    if unmapped:
        print(f"UNMAPPED CALLOUTS (add each to scripts/callouts_{map_slug}.py; their rows are dropped as "
              "UNMAPPED_ZONE):")
        for c, n in Counter(norm(u) for u in unmapped).most_common():
            print("   %-38s x%d" % (c, n))
        if not allow_unmapped:
            raise SystemExit(f"ABORT - {len(unmapped)} callout(s) unmapped, no pack written. Add them to "
                             f"scripts/callouts_{map_slug}.py, or pass --allow-unmapped to ship the pack "
                             "without those rows.")

    rows.sort(key=lambda z: z["cs"])

    # Title = stable identity ("B Site Cam 2") + the creator's own words. The
    # identity half guarantees uniqueness and sorts sensibly in the library;
    # the caption half is what actually tells a player why the spot is good.
    seen_key = Counter()
    for r in rows:
        tgt, ability = r.pop("_key")
        desc = r.pop("_desc")
        seen_key[(tgt, ability)] += 1
        ident = f"{zone_label(tgt)} {AB_SHORT.get(ability, ability)} {seen_key[(tgt, ability)]}"
        r["title"] = f"{ident} — {desc}" if desc else ident
    ordered = ["cs", "title", "ability", "technique", "target", "stand", "side", "spans"]
    rows = [{k: r[k] for k in ordered} for r in rows]

    pack = {"video_id": video, "map_slug": map_slug, "game_slug": GAME, "author": AUTHOR,
            "lineups": rows, "note": note}
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(pack, fh, indent=1)

    print("\nWROTE %d rows -> %s" % (len(rows), out_path))
    print("ability:", dict(Counter(r["ability"] for r in rows)))
    print("side:", dict(Counter(r["side"] for r in rows)))
    print("target zones:", dict(Counter(r["target"] for r in rows)))
    print("degenerate stand==target: %d %s" % (len(degenerate), degenerate))
    print("\nEXCLUDED (%d):" % len(excluded))
    for nn, name, status, why in excluded:
        print("  %-5s %-46s %-24s %s" % (nn, str(name)[:44], status, why))


if __name__ == "__main__":
    main()
