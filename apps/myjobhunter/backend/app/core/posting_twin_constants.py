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

# Fewer word pairs than this in either description: too little text to tell.
DESCRIPTION_MIN_WORD_PAIRS = 20
