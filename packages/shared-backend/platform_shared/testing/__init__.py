"""Shared test utilities for platform_shared consuming apps.

Modules
-------
- ``factories``: canonical pytest user fixtures, so each app's ``conftest.py``
  imports them instead of re-implementing them::

      from platform_shared.testing.factories import make_user_fixture, make_api_user_factory

- ``factories.install_fast_password_helper``: swaps argon2 for a fast hasher in
  tests. Every app ``conftest.py`` calls it before importing any app code;
  importing ``factories`` alone installs nothing.
- ``model_loading``: ``load_all_models`` imports every model file so
  ``Base.metadata`` is complete.
- ``account_deletion_schema`` / ``account_deletion_assertions``: pure schema
  checks and the one-call assertions that keep account deletion from leaving
  user data behind. Works on code metadata or a reflected migrated database.
- ``check_constraint_drift`` / ``check_constraint_text`` / ``migrated_database``: compare the CHECKs the models
  declare with the ones in a database migrated to ``head``, both ways: each model CHECK is there as written, and
  each database CHECK is on a model or listed with a reason (alembic's own comparison ignores CHECK bodies).
  Every app backend calls ``assert_checks_match_database`` from ``tests/test_check_constraints_match_migrations.py``.
- ``models_match_migrations`` / ``model_migration_difference``: ``assert_models_match_migrations(engine, metadata,
  known_drift=...)`` walks alembic's ``compare_metadata`` against a migrated database and names each difference as
  ``(operation, table, column / index / constraint)``; an app's ``tests/test_models_match_migrations.py`` calls it.
- ``sqlite_metadata``: makes PostgreSQL-only column types work in SQLite tests.
- ``audited_write_case``: runs a repository write on a seeded row and checks
  the ``audit_logs`` rows it left (table, record id, operation, fields, actor).
- ``streamed_response``: an ``httpx.Response`` with an unread body, for
  ``MockTransport`` tests of code that streams the raw body.
- ``client_request``: a real Starlette ``Request`` from a given client address
  or ``X-Forwarded-For`` value, for code that reads the caller's IP.
- ``client_network_assertions``: one-call checks that a per-client limit gives
  an IPv6 /64 one budget (``assert_one_budget_per_ipv6_64``) and an IPv6 /48
  one shared budget (``assert_one_budget_per_ipv6_48``), so rotating
  addresses or /64s gets no fresh allowance, and that a set of limiters are
  all two-tier (``assert_client_network_limiters``).
- ``anonymous_routes``: ``anonymous_route_problems(app, exempt=...)`` walks every
  mounted route and lists each one a signed-out caller reaches that charges no rate
  limiter and isn't exempt with a reason (``limiter_charges`` reads the code for
  limiter calls; ``route_verdict`` holds one route's result). Every backend's
  ``tests/test_anonymous_routes_limited.py`` asserts it returns ``[]``.
- ``route_limit_assertions``: ``assert_route_refused_past_budget`` checks a route
  answers 429 to a network that spent its limiter's budget, and only to that one.
- ``scrub_proof_marker``: a unique text (``scrub_proof_marker("auth-chain")``) for a test to send in
  a client error report and find the stored report by. Reports are scrubbed before they are stored,
  and a hyphenated ``uuid4`` is sometimes rewritten (it can read as an EIN), so never build the
  marker from one.

See each module's docstring for full usage examples.
"""
