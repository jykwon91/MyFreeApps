"""Limits for deciding that two listings with one fingerprint are one posting."""
from __future__ import annotations

# A posting the user dismissed or applied to keeps later listings of it out of
# the inbox only this long after the decision (or after it was last listed):
# a company that lists the same title again months later is usually hiring again.
TURNED_DOWN_WINDOW_DAYS = 90

# Share of the shorter description's word pairs the other one must contain.
# Copies of one posting (one per publisher, some cut short, some with a header
# or footer of their own) share nearly all of them; two requisitions under one
# title (an agency's two clients, two teams at one employer) share the
# boilerplate (about us, benefits, EEO) and little else.
DESCRIPTION_MATCH_THRESHOLD = 0.8

# The shorter description must have at least this many word pairs, and at
# least this share of the longer one's, or the answer is "can't tell" (never a
# merge). A snippet that is mostly the employer's about-us and EEO text is
# contained in every posting of that employer, so it must not count as a copy.
# A publisher's copy cut to 70% still passes.
DESCRIPTION_MIN_WORD_PAIRS = 50
DESCRIPTION_MIN_LENGTH_RATIO = 0.5
