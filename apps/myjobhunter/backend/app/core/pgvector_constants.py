"""pgvector settings the discovery prefilter depends on."""
from __future__ import annotations

# The ``lists`` value of ``ix_discovered_jobs_embedding`` (migration
# ``discemb260511_pgvector_embeddings``). Probing this many lists visits every
# list, which makes an ivfflat search exact.
IVFFLAT_LISTS = 100
