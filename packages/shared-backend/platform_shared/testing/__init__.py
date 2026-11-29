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

See each module's docstring for full usage examples.
"""
