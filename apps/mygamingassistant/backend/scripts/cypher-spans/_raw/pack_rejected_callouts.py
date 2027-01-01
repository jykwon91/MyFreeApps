"""Names the retired Cypher/Killjoy pack table accepted that the per-map callout modules deliberately do not.

DATA ONLY. build_cypher_pack.zone() consults this BEFORE its suffix fallback, so each name is always
UNMAPPED_ZONE (reported, and the run fails) and is never read through a shorter row of another place:
"lotus mid bend" would otherwise fall to the bare "bend" row (C Bend, c-site). To accept one of these,
add it to scripts/callouts_<map>.py with its evidence and delete it here.
"""

REJECTED_CALLOUTS = {
    "ascent": {
        "a": (
            "Bare site letter: ambiguous on its own, and the modules withhold bare forms by design. "
            "It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "a link": (
            "Not an Ascent callout: Riot's only Link is Mid Link (mid). It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "a ramp": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "a stairs": (
            "No Riot callout, module row or cited source for this name; only the retired table had "
            "it, with no evidence. Left unmapped on purpose: read through the bare 'stairs' row it "
            "would zone b-site. It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "b": (
            "Bare site letter: ambiguous on its own, and the modules withhold bare forms by design. "
            "It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "b link": (
            "Not an Ascent callout: Riot's only Link is Mid Link (mid). It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "b ramp": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "b short": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "short": (
            "Bare 'short' is ambiguous (the module's 'a short' is a-site); not a Riot callout. It is "
            "dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "switch": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "tiles": (
            "Not an Ascent callout (Riot's mid callouts are Top, Bottom, Courtyard, Link, Catwalk, "
            "Cubby, Pizza, Market). It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
    },
    "breeze": {
        "a": (
            "Bare site letter: ambiguous on its own, and the modules withhold bare forms by design. "
            "It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "a cave": (
            "No Riot callout, module row or cited source for this name; only the retired table had "
            "it, with no evidence. It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "a hall": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "a heaven": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "b": (
            "Bare site letter: ambiguous on its own, and the modules withhold bare forms by design. "
            "It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "b hall": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "bridge": (
            "Bare form contradicts Riot: A Bridge is inside ct-spawn, the legacy a-site was wrong; "
            "write 'A Bridge'. It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "cannon": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "cave": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "elbow": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "halls": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "nest": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "snake": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "switch": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "tube": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "tunnel": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
    },
    "haven": {
        "a": (
            "Bare site letter: ambiguous on its own, and the modules withhold bare forms by design. "
            "It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "a heaven": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "a ramp": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "b": (
            "Bare site letter: ambiguous on its own, and the modules withhold bare forms by design. "
            "It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "c": (
            "Bare site letter: ambiguous on its own, and the modules withhold bare forms by design. "
            "It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "c ramp": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "courtyard": (
            "Bare form contradicts Riot: Mid Courtyard is a-lobby (d=0.066), the legacy b-site was "
            "wrong; write 'Mid Courtyard'. It is dropped as UNMAPPED_ZONE and the run fails, naming "
            "it."
        ),
        "heaven": (
            "Not a Haven callout in Riot's list; no module or source evidence for the name. It is "
            "dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
    },
    "lotus": {
        "a": (
            "Bare site letter: ambiguous on its own, and the modules withhold bare forms by design. "
            "It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "a hall": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "b": (
            "Bare site letter: ambiguous on its own, and the modules withhold bare forms by design. "
            "It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "b hall": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "b link": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "b lobby": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "b tree": (
            "Riot's only Tree is A Tree (a-site); the legacy b-site has no Riot support. It is "
            "dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "c": (
            "Bare site letter: ambiguous on its own, and the modules withhold bare forms by design. "
            "It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "c tree": (
            "Riot's only Tree is A Tree (a-site); the legacy c-main has no Riot support. It is "
            "dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "mid bend": (
            "Not a Riot Lotus callout (Mid Bend is a Summit callout); the retired table had it as "
            "mid. Left unmapped on purpose: read through the bare 'bend' row (C Bend) it would zone "
            "c-site, a different place. It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
    },
    "split": {
        "a": (
            "Bare site letter: ambiguous on its own, and the modules withhold bare forms by design. "
            "It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "b": (
            "Bare site letter: ambiguous on its own, and the modules withhold bare forms by design. "
            "It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
    },
    "summit": {
        "a boxes": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "a cliff": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "a door": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "a doors": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "a entrance": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "a entry": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "a pillar": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "a rock": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "a short": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "a temple": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "a tower": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "b alley": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "b boxes": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "b entry": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "b pagoda": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "b short": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "b stairs": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "bend": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "boxes": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "bridge": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "cable car": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "cave": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "courtyard": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "pagoda": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "restaurant": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "tower": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "trophy": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
        "window": (
            "Bare form of a map spot: not a Riot callout as written (Riot's are qualified) and the "
            "modules withhold unqualified forms; no source evidence it is in use. It is dropped as "
            "UNMAPPED_ZONE and the run fails, naming it."
        ),
    },
    "sunset": {
        "a": (
            "Bare site letter: ambiguous on its own, and the modules withhold bare forms by design. "
            "It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "a heaven": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "a ramp": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "a stairs": (
            "No Riot callout, module row or cited source for this name; only the retired table had "
            "it, with no evidence. Left unmapped on purpose: read through the bare 'stairs' row it "
            "would zone b-site. It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "b": (
            "Bare site letter: ambiguous on its own, and the modules withhold bare forms by design. "
            "It is dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "b alley": (
            "Riot's only Alley is A Alley (a-site); the legacy b-main has no Riot support. It is "
            "dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "b hall": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
        "b link": (
            "Riot's only Link is A Link (a-site); the legacy b-site has no Riot support. It is "
            "dropped as UNMAPPED_ZONE and the run fails, naming it."
        ),
        "b window": (
            "Not a Riot callout for this map and not in any module or source comment; hand-written in "
            "the retired table with no cited evidence. It is dropped as UNMAPPED_ZONE and the run "
            "fails, naming it."
        ),
    },
}
