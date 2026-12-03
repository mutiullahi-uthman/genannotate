import unittest
from unittest.mock import patch

from app.core.telemetry import initialize_telemetry, scrub_sentry_event


class SentryEventPrivacyTests(unittest.TestCase):
    def test_scrubber_removes_sensitive_event_fields(self):
        event = {
            "user": {"email": "user@example.test"},
            "extra": {"celery-task-args": ["private task data"]},
            "request": {
                "url": "https://api.example.test/items?secret=value",
                "query_string": "secret=value",
                "data": {"text": "private request data"},
                "cookies": {"session": "cookie-value"},
                "headers": {"Authorization": "Bearer token"},
                "method": "POST",
            },
            "breadcrumbs": [
                {
                    "message": "private log message",
                    "data": {"payload": "private breadcrumb data"},
                    "category": "http",
                }
            ],
            "message": "private error message",
            "exception": {
                "values": [{"type": "RuntimeError", "value": "private exception"}]
            },
        }

        scrubbed = scrub_sentry_event(event, {})

        self.assertNotIn("user", scrubbed)
        self.assertNotIn("extra", scrubbed)
        self.assertEqual(scrubbed["request"], {"method": "POST"})
        self.assertEqual(
            scrubbed["breadcrumbs"],
            [{"category": "http"}],
        )
        self.assertNotIn("message", scrubbed)
        self.assertEqual(
            scrubbed["exception"]["values"],
            [{"type": "RuntimeError"}],
        )

    def test_scrubber_handles_sentry_breadcrumb_container(self):
        event = {
            "breadcrumbs": {
                "values": [
                    {
                        "message": "private log message",
                        "data": {"payload": "private breadcrumb data"},
                        "category": "http",
                    }
                ]
            }
        }

        scrubbed = scrub_sentry_event(event, {})

        self.assertEqual(
            scrubbed["breadcrumbs"]["values"],
            [{"category": "http"}],
        )

    @patch("app.core.telemetry.sentry_sdk.init")
    def test_sentry_is_not_initialized_twice(self, init_sentry):
        with patch("app.core.telemetry.sentry_sdk.is_initialized", return_value=True):
            initialize_telemetry()

        init_sentry.assert_not_called()

    @patch("app.core.telemetry.sentry_sdk.init")
    def test_sentry_initializes_for_error_reporting_without_pii(self, init_sentry):
        with (
            patch("app.core.telemetry.sentry_sdk.is_initialized", return_value=False),
            patch("app.core.telemetry.settings.SENTRY_DSN", "https://key@example.test/1"),
            patch("app.core.telemetry.settings.APP_ENV", "production"),
            patch("app.core.telemetry.settings.APP_NAME", "GenAnnotate"),
            patch("app.core.telemetry.settings.APP_VERSION", "1.2.3"),
        ):
            initialize_telemetry()

        init_sentry.assert_called_once_with(
            dsn="https://key@example.test/1",
            environment="production",
            release="GenAnnotate@1.2.3",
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


if __name__ == "__main__":
    unittest.main()
