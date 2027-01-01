"""Sentry initialisation with fail-loud production enforcement.

Each app's ``app/core/observability.py`` is a thin wrapper around
``init_sentry()`` that injects the app's own ``settings.sentry_dsn`` and
``settings.environment`` values — keeping the call sites in main.py
unchanged while the actual SDK init logic lives here, in platform_shared.

In production (``environment="production"``), a missing DSN is a
deployment-time fault — not a graceful degradation. The FastAPI lifespan
calls ``init_sentry()`` at boot; if the DSN is absent in prod, it raises
``SentryNotConfiguredError`` which crashes the lifespan and fails the
deploy's health check. Nothing rolls back on its own: the app stays down
until the DSN is set or the operator brings back the previous image.

In non-production environments (``development``, ``test``, etc.), Sentry is
optional — ``init_sentry()`` exits silently when the DSN is empty.
"""

import logging

import sentry_sdk
from sentry_sdk.integrations.logging import (
    LoggingIntegration,
    ignore_logger,
    ignore_logger_for_events,
)
from sentry_sdk.types import Breadcrumb, BreadcrumbHint, Event, Hint, Log, SpanJSON

from platform_shared.core.client_error_constants import CLIENT_ERROR_LOGGER_NAME
from platform_shared.core.http_client_logging import quiet_http_client_loggers
from platform_shared.core.sentry_constants import SENTRY_DATA_COLLECTION
from platform_shared.core.sentry_database_scrubbing import (
    scrub_breadcrumb,
    scrub_event,
    scrub_log,
)
from platform_shared.core.sentry_path_scrubbing import scrub_event_paths, scrub_span_paths
from platform_shared.core.sentry_sampling import sample_trace
from platform_shared.core.sentry_url_scrubbing import (
    scrub_breadcrumb_urls,
    scrub_event_urls,
    scrub_log_urls,
    scrub_span_urls,
)

logger = logging.getLogger(__name__)

_PROD_ENV = "production"

# Loggers whose WARNING+ output is library-internal cruft, not signal worth
# burning Sentry quota on. Events whose ``logger`` field starts with any of
# these prefixes are dropped via ``before_send`` before transport. Keep
# this list narrow and intentional — the goal is dropping known noise, not
# blanket-suppressing third-party libraries.
#
# - googleapiclient: emits an INFO/WARNING line every time it auto-refreshes
#   a 401-expired token ("Refreshing credentials due to a 401 response.
#   Attempt 1/2.") and a deprecation WARNING for ``file_cache is only
#   supported with oauth2client<4.0.0`` on every Gmail API client construction.
#   Both are normal library behaviour, not actionable signal.
# - google.auth: same family — refresh-token / metadata-server logs.
_NOISE_LOGGER_PREFIXES = (
    "googleapiclient",
    "google.auth",
)


def _drop_known_noise(event: Event, _hint: Hint) -> Event | None:
    """Sentry ``before_send`` hook — drop events from known-noisy loggers.

    Returning ``None`` causes the SDK to discard the event before transport.
    Only filters log-record events from the noise allowlist above; uncaught
    exceptions and explicit ``capture_*`` calls are unaffected.
    """
    logger_name = event.get("logger") or ""
    if any(logger_name.startswith(prefix) for prefix in _NOISE_LOGGER_PREFIXES):
        return None
    return event


def _before_send(event: Event, hint: Hint) -> Event | None:
    """The ``before_send`` chain: drop known noise, take secret path values out,
    summarise database errors, then reduce the URLs left in the text.

    The noise filter is deleted when the Sentry plan is upgraded; the scrubbers
    stay. The URL scrubber is the last step because it only removes text: nothing
    the database scrubber re-formats from the log record can bring a URL back.
    """
    if _drop_known_noise(event, hint) is None:
        return None
    return scrub_event_urls(scrub_event(scrub_event_paths(event, hint), hint), hint)


def _before_breadcrumb(crumb: Breadcrumb, hint: BreadcrumbHint) -> Breadcrumb | None:
    scrubbed = scrub_breadcrumb(crumb, hint)
    return None if scrubbed is None else scrub_breadcrumb_urls(scrubbed, hint)


def _before_send_span(span: SpanJSON, hint: Hint) -> SpanJSON:
    return scrub_span_urls(scrub_span_paths(span, hint), hint)


def _before_send_log(log: Log, hint: Hint) -> Log:
    return scrub_log_urls(scrub_log(log, hint), hint)


class SentryNotConfiguredError(RuntimeError):
    """Raised at boot when ``SENTRY_DSN`` is missing in a production environment.

    Distinct from a transient network outage: this is a deployment-time fault
    that should crash the app immediately so the healthcheck catches it.
    """


def init_sentry(*, dsn: str, environment: str) -> None:
    """Initialise the Sentry SDK.

    Args:
        dsn: The Sentry project DSN. Empty string disables Sentry in
            non-production environments and raises in production.
        environment: The deployment environment name. ``"production"``
            triggers fail-loud DSN enforcement; any other value lets an
            empty DSN slide as no-op.

    Raises:
        SentryNotConfiguredError: If ``environment="production"`` and
            ``dsn`` is empty.
    """
    # httpx's INFO line holds the whole URL; it is never produced, in any app, Sentry or not.
    quiet_http_client_loggers()
    if not dsn:
        if environment == _PROD_ENV:
            raise SentryNotConfiguredError(
                "SENTRY_DSN is required in production. "
                "Set SENTRY_DSN in the app's backend/.env.docker."
            )
        # Non-production: Sentry is optional — skip silently.
        return

    # LoggingIntegration:
    # - breadcrumb_level=INFO → INFO+ logs ride along as breadcrumbs on
    #                           later events (debug context).
    # - event_level=WARNING   → only WARNING+ logs become standalone
    #                           Sentry events.
    # - level=None            → no Sentry Logs. 3.x sends INFO+ as Sentry
    #                           Logs by default; that channel stays closed.
    #
    # Was previously event_level=INFO, which forwarded every /health
    # request log as its own Sentry event. That blew through the
    # project's quota (~36h before 2026-05-06 18:00 UTC) and silently
    # rate-limited ALL subsequent events — including the warning
    # captures we rely on for missing-storage observability.
    # WARNING+ is the correct ceiling: loud enough that orphan-storage,
    # boot-guard, and silent-fail warnings reach Sentry; quiet enough
    # that request-log noise doesn't burn the quota.
    logging_integration = LoggingIntegration(
        level=None,
        event_level=logging.WARNING,
        breadcrumb_level=logging.INFO,
    )
    # One line per error report a phone or website sent. The reports are
    # stored in the app's own table; as Sentry events, breadcrumbs or logs they
    # would only spend the free plan's quota, and anyone can send them.
    ignore_logger_for_events(CLIENT_ERROR_LOGGER_NAME)
    ignore_logger(CLIENT_ERROR_LOGGER_NAME)

    try:
        sentry_sdk.init(
            dsn=dsn,
            data_collection=SENTRY_DATA_COLLECTION,
            max_request_body_size="never",
            traces_sampler=sample_trace,
            environment=environment,
            integrations=[logging_integration],
            # Database error messages carry row values and bound parameters, and
            # URLs carry secrets and what a user typed: every event, breadcrumb,
            # span and Sentry log is scrubbed of them.
            before_send=_before_send,
            before_breadcrumb=_before_breadcrumb,
            before_send_span=_before_send_span,
            before_send_log=_before_send_log,
        )
    except Exception:
        logger.warning(
            "Sentry initialisation failed — error reporting will be unavailable.",
            exc_info=True,
        )
        raise
