import re
import unittest

from fastapi.testclient import TestClient

from app.main import app, fastapi_app


class PrometheusMetricsTests(unittest.TestCase):
    def test_metrics_endpoint_exposes_request_metrics_without_openapi_route(self):
        client = TestClient(app)
        client.get("/api/v1/health")

        response = client.get("/metrics")

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.headers["content-type"].startswith("text/plain"))
        self.assertRegex(
            response.text,
            re.compile(
                r'genannotate_http_requests_total\{method="GET",status_code="200"\} [0-9.]+'
            ),
        )
        self.assertIn("genannotate_http_request_duration_seconds_bucket", response.text)
        self.assertNotIn("/metrics", fastapi_app.openapi()["paths"])


if __name__ == "__main__":
    unittest.main()
