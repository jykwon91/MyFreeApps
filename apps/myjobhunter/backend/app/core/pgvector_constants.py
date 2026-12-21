"""pgvector settings the discovery prefilter depends on."""
from __future__ import annotations

# Iterative index scans (``ivfflat.iterative_scan``, ``ivfflat.max_probes``)
# arrived in pgvector 0.8.0. Without them a filtered ivfflat query returns
# only the matches inside the probed lists, so fewer rows than asked for.
MIN_PGVECTOR_VERSION: tuple[int, int, int] = (0, 8, 0)

# Upper bound on the lists an iterative scan may visit: the index's ``lists``
# value (``discemb260511_pgvector_embeddings``), i.e. at most every list once.
IVFFLAT_MAX_PROBES = 100
