import unittest

from fastapi.testclient import TestClient

from app.main import app, fastapi_app


class OpenAPIDocsTests(unittest.TestCase):
    def test_swagger_and_openapi_contract_are_available(self):
        client = TestClient(app)

        docs_response = client.get("/docs")
        schema_response = client.get("/openapi.json")

        self.assertEqual(docs_response.status_code, 200)
        self.assertEqual(schema_response.status_code, 200)

        schema = schema_response.json()
        self.assertEqual(schema["info"]["title"], "GenAnnotate API")
        self.assertEqual(schema["info"]["version"], fastapi_app.version)
        self.assertIn("/api/v1/auth/me", schema["paths"])
        self.assertNotIn("/api/v1/health", schema["paths"])

    def test_project_routes_document_bearer_auth_and_project_header(self):
        schema = fastapi_app.openapi()
        dataset_list = schema["paths"]["/api/v1/datasets"]["get"]
        auth_me = schema["paths"]["/api/v1/auth/me"]["get"]
        security_scheme = schema["components"]["securitySchemes"]["HTTPBearer"]
        project_header = next(
            parameter
            for parameter in dataset_list["parameters"]
            if parameter["name"] == "X-Project-ID"
        )

        self.assertEqual(security_scheme["scheme"], "bearer")
        self.assertIn("Firebase ID token", security_scheme["description"])
        self.assertTrue(auth_me["security"])
        self.assertTrue(dataset_list["security"])
        self.assertIn("Active project UUID", project_header["description"])
        documented_tags = {tag["name"] for tag in schema["tags"]}
        used_tags = {
            tag
            for path_item in schema["paths"].values()
            for operation in path_item.values()
            if isinstance(operation, dict)
            for tag in operation.get("tags", [])
        }
        self.assertLessEqual(used_tags, documented_tags)


if __name__ == "__main__":
    unittest.main()
