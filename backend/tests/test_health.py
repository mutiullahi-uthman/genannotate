import unittest

from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app, fastapi_app


class HealthEndpointTests(unittest.TestCase):
    def test_api_health_check_is_available_without_authentication(self):
        response = TestClient(app).get("/api/v1/health")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})

    def test_unhandled_errors_include_cors_headers(self):
        def fail():
            raise RuntimeError("test error")

        fastapi_app.add_api_route(
            "/_test/unhandled-error",
            fail,
            include_in_schema=False,
        )
        error_route = fastapi_app.router.routes[-1]
        try:
            response = TestClient(
                app,
                raise_server_exceptions=False,
            ).get(
                "/_test/unhandled-error",
                headers={"Origin": settings.FRONTEND_ORIGINS[0]},
            )
        finally:
            fastapi_app.router.routes.remove(error_route)

        self.assertEqual(response.status_code, 500)
        self.assertEqual(
            response.headers["access-control-allow-origin"],
            settings.FRONTEND_ORIGINS[0],
        )


if __name__ == "__main__":
    unittest.main()
