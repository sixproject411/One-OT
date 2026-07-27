import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from google.auth.exceptions import GoogleAuthError

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import gmail_auth


class GmailAuthTests(unittest.TestCase):
    def test_missing_credentials_file_is_authentication_error(self):
        with tempfile.TemporaryDirectory() as tempdir:
            directory = Path(tempdir)
            with (
                patch.object(gmail_auth, "TOKEN_FILE", directory / "token.json"),
                patch.object(gmail_auth, "CREDENTIALS_FILE", directory / "credentials.json"),
            ):
                with self.assertRaisesRegex(GoogleAuthError, "credentials.json"):
                    gmail_auth.get_credentials()

    def test_malformed_token_json_is_authentication_error(self):
        with tempfile.TemporaryDirectory() as tempdir:
            directory = Path(tempdir)
            token_file = directory / "token.json"
            token_file.write_text("not-json", encoding="utf-8")
            with patch.object(gmail_auth, "TOKEN_FILE", token_file):
                with self.assertRaises(GoogleAuthError):
                    gmail_auth.get_credentials()

    def test_refresh_failure_is_authentication_error(self):
        credentials = MagicMock(valid=False, expired=True, refresh_token="refresh-token")
        credentials.refresh.side_effect = RuntimeError("refresh failed")

        with tempfile.TemporaryDirectory() as tempdir:
            token_file = Path(tempdir) / "token.json"
            token_file.write_text("{}", encoding="utf-8")
            with patch.object(gmail_auth, "TOKEN_FILE", token_file), patch.object(
                gmail_auth.Credentials, "from_authorized_user_file", return_value=credentials
            ):
                with self.assertRaisesRegex(GoogleAuthError, "refresh failed"):
                    gmail_auth.get_credentials()

    def test_oauth_setup_failure_is_authentication_error(self):
        with tempfile.TemporaryDirectory() as tempdir:
            directory = Path(tempdir)
            credentials_file = directory / "credentials.json"
            credentials_file.write_text("{}", encoding="utf-8")
            with (
                patch.object(gmail_auth, "TOKEN_FILE", directory / "token.json"),
                patch.object(gmail_auth, "CREDENTIALS_FILE", credentials_file),
                patch.object(
                    gmail_auth.InstalledAppFlow,
                    "from_client_secrets_file",
                    side_effect=ValueError("OAuth configuration is invalid"),
                ),
            ):
                with self.assertRaisesRegex(GoogleAuthError, "OAuth configuration is invalid"):
                    gmail_auth.get_credentials()

    def test_oauth_browser_failure_is_authentication_error(self):
        flow = MagicMock()
        flow.run_local_server.side_effect = RuntimeError("browser callback failed")

        with tempfile.TemporaryDirectory() as tempdir:
            directory = Path(tempdir)
            credentials_file = directory / "credentials.json"
            credentials_file.write_text("{}", encoding="utf-8")
            with (
                patch.object(gmail_auth, "TOKEN_FILE", directory / "token.json"),
                patch.object(gmail_auth, "CREDENTIALS_FILE", credentials_file),
                patch.object(
                    gmail_auth.InstalledAppFlow,
                    "from_client_secrets_file",
                    return_value=flow,
                ),
            ):
                with self.assertRaisesRegex(GoogleAuthError, "browser callback failed"):
                    gmail_auth.get_credentials()

        flow.run_local_server.assert_called_once_with(port=0)


if __name__ == "__main__":
    unittest.main()
