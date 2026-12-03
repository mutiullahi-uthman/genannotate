from collections.abc import Mapping
from typing import Any

import sentry_sdk

from app.core.config import settings


def scrub_sentry_event(
    event: dict[str, Any],
    _hint: dict[str, Any],
) -> dict[str, Any]:
    event.pop("message", None)
    event.pop("logentry", None)
    event.pop("transaction", None)
    event.pop("user", None)
    event.pop("extra", None)

    exception = event.get("exception")
    if isinstance(exception, dict):
        values = exception.get("values")
        if isinstance(values, list):
            for value in values:
                if isinstance(value, dict):
                    value.pop("value", None)

    request = event.get("request")
    if isinstance(request, dict):
        for key in ("url", "query_string", "data", "cookies", "headers", "env"):
            request.pop(key, None)

    breadcrumbs = event.get("breadcrumbs")
    if isinstance(breadcrumbs, list):
        values = breadcrumbs
    elif isinstance(breadcrumbs, Mapping):
        values = breadcrumbs.get("values")
    else:
        values = None

    if isinstance(values, list):
        for breadcrumb in values:
            if isinstance(breadcrumb, dict):
                breadcrumb.pop("message", None)
                breadcrumb.pop("data", None)

    return event


def initialize_telemetry() -> None:
    if not settings.SENTRY_DSN or sentry_sdk.is_initialized():
        return

    sentry_sdk.init(
        dsn=settings.SENTRY_DSN,
        environment=settings.APP_ENV,
        release=f"{settings.APP_NAME}@{settings.APP_VERSION}",
        data_collection={
            "user_info": False,
            "cookies": {"mode": "off"},
            "http_headers": {"request": {"mode": "off"}},
            "http_bodies": [],
            "url_query_params": {"mode": "off"},
            "stack_frame_variables": False,
            "frame_context_lines": 0,
            "database_query_data": False,
            "queues": False,
        },
        traces_sample_rate=0.0,
        before_send=scrub_sentry_event,
    )
