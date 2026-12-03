import unittest
from unittest.mock import Mock, patch

from app.core.config import settings
from app.services.blob_storage_service import BlobStorageService


class BlobStorageServiceTests(unittest.TestCase):
    def setUp(self):
        self.credentials = Mock()
        self.credentials.valid = True
        self.credentials.token = "adc-access-token"
        self.default_credentials_patch = patch(
            "app.services.blob_storage_service.google.auth.default",
            return_value=(self.credentials, settings.FIREBASE_PROJECT_ID),
        )
        self.default_credentials_mock = self.default_credentials_patch.start()
        self.addCleanup(self.default_credentials_patch.stop)
        self.signing_account_patch = patch.object(
            settings,
            "GCS_SIGNING_SERVICE_ACCOUNT",
            "storage-signer@example.iam.gserviceaccount.com",
        )
        self.signing_account_patch.start()
        self.addCleanup(self.signing_account_patch.stop)

        self.bucket = Mock()
        self.client = Mock()
        self.client.bucket.return_value = self.bucket
        self.client_patch = patch(
            "app.services.blob_storage_service.storage.Client",
            return_value=self.client,
        )
        self.storage_client_mock = self.client_patch.start()
        self.addCleanup(self.client_patch.stop)
        self.service = BlobStorageService()
        self.default_credentials_mock.assert_called_once_with(
            scopes=["https://www.googleapis.com/auth/cloud-platform"],
        )
        self.storage_client_mock.assert_called_once_with(
            project=settings.FIREBASE_PROJECT_ID,
            credentials=self.credentials,
        )

    def test_creates_a_short_lived_non_overwriting_put_url(self):
        blob = self.bucket.blob.return_value
        blob.generate_signed_url.return_value = "https://signed.example/upload"

        signed_url = self.service.create_signed_upload_url(
            "projects/p/datasets/d/file.csv",
            "text/csv",
        )

        self.assertEqual(signed_url, "https://signed.example/upload")
        blob.generate_signed_url.assert_called_once_with(
            version="v4",
            expiration=self.service.UPLOAD_URL_TTL,
            method="PUT",
            content_type="text/csv",
            query_parameters={"ifGenerationMatch": "0"},
            service_account_email="storage-signer@example.iam.gserviceaccount.com",
            access_token="adc-access-token",
        )

    def test_verifies_uploaded_size_and_content_type(self):
        blob = self.bucket.blob.return_value
        blob.size = 10
        blob.content_type = "text/csv"
        blob.md5_hash = "checksum"

        checksum = self.service.verify_uploaded_file(
            "projects/p/datasets/d/file.csv",
            expected_size=10,
            expected_content_type="text/csv",
        )

        self.assertEqual(checksum, "checksum")
        blob.reload.assert_called_once_with()
        blob.delete.assert_not_called()

    def test_refreshes_adc_credentials_before_signing(self):
        self.credentials.valid = False
        self.credentials.refresh.side_effect = lambda _: setattr(
            self.credentials,
            "token",
            "refreshed-access-token",
        )
        blob = self.bucket.blob.return_value
        blob.generate_signed_url.return_value = "https://signed.example/download"

        self.service.create_signed_download_url(
            "projects/p/datasets/d/file.csv",
            "file.csv",
        )

        self.credentials.refresh.assert_called_once()
        self.assertEqual(
            blob.generate_signed_url.call_args.kwargs["access_token"],
            "refreshed-access-token",
        )

    def test_requires_a_signing_service_account_for_adc(self):
        with patch.object(settings, "GCS_SIGNING_SERVICE_ACCOUNT", None):
            with self.assertRaisesRegex(
                ValueError,
                "GCS_SIGNING_SERVICE_ACCOUNT must be set",
            ):
                self.service.create_signed_upload_url(
                    "projects/p/datasets/d/file.csv",
                    "text/csv",
                )

    def test_deletes_upload_when_declared_size_does_not_match(self):
        blob = self.bucket.blob.return_value
        blob.size = 11
        blob.content_type = "text/csv"

        with self.assertRaisesRegex(ValueError, "size does not match"):
            self.service.verify_uploaded_file(
                "projects/p/datasets/d/file.csv",
                expected_size=10,
                expected_content_type="text/csv",
            )

        blob.delete.assert_called_once_with()


if __name__ == "__main__":
    unittest.main()
