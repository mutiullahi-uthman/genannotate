import time
import unittest
from unittest.mock import patch

from fastapi import HTTPException

from app.core.auth import verify_firebase_token


class FirebaseTokenTests(unittest.TestCase):
    @patch("app.core.auth.firebase_auth.verify_id_token")
    def test_verifies_token_revocation(self, verify_id_token):
        decoded = {"uid": "firebase-user", "iat": int(time.time())}
        verify_id_token.return_value = decoded

        result = verify_firebase_token("valid-token")

        self.assertEqual(result, decoded)
        verify_id_token.assert_called_once_with(
            "valid-token",
            check_revoked=True,
            clock_skew_seconds=5,
        )

    def test_logs_firebase_verification_error_without_exposing_token(self):
        error = ValueError("revoked")

        with (
            patch(
                "app.core.auth.firebase_auth.verify_id_token",
                side_effect=error,
            ),
            patch("app.core.auth.logger.warning") as warning,
        ):
            with self.assertRaises(HTTPException) as raised:
                verify_firebase_token("revoked-token")

        self.assertEqual(raised.exception.status_code, 401)
        warning.assert_called_once_with("Authentication failed: %s", error)

    @patch("app.core.auth.firebase_auth.verify_id_token")
    def test_rejects_token_older_than_five_minutes(self, verify_id_token):
        verify_id_token.return_value = {
            "uid": "firebase-user",
            "iat": int(time.time()) - 301,
        }

        with self.assertRaises(HTTPException) as raised:
            verify_firebase_token("stale-token")

        self.assertEqual(raised.exception.status_code, 401)

    def test_accepts_token_within_clock_skew(self):
        decoded = {"uid": "firebase-user", "iat": 1001}
        with (
            patch("app.core.auth.time.time", return_value=1000),
            patch(
                "app.core.auth.firebase_auth.verify_id_token",
                return_value=decoded,
            ) as verify_id_token,
        ):
            result = verify_firebase_token("slightly-future-token")

        self.assertEqual(result, decoded)
        verify_id_token.assert_called_once_with(
            "slightly-future-token",
            check_revoked=True,
            clock_skew_seconds=5,
        )

    def test_rejects_token_beyond_clock_skew(self):
        decoded = {"uid": "firebase-user", "iat": 1006}
        with (
            patch("app.core.auth.time.time", return_value=1000),
            patch(
                "app.core.auth.firebase_auth.verify_id_token",
                return_value=decoded,
            ),
        ):
            with self.assertRaises(HTTPException) as raised:
                verify_firebase_token("future-token")

        self.assertEqual(raised.exception.status_code, 401)
        self.assertEqual(raised.exception.detail, "Token expired")


if __name__ == "__main__":
    unittest.main()
