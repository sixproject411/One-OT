import contextlib
import io
import json
import os
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import MagicMock, patch

from google.auth.exceptions import GoogleAuthError
from googleapiclient.errors import HttpError

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import gmail_tool


class FixedDatetime(datetime):
    @classmethod
    def now(cls, tz=None):
        return cls(2026, 7, 27, 12, 34, 56, tzinfo=tz)


class GmailToolTests(unittest.TestCase):
    def run_cli(self, arguments: list[str]) -> tuple[int, str, str]:
        stdout = io.StringIO()
        stderr = io.StringIO()
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            exit_code = gmail_tool.main(arguments)
        return exit_code, stdout.getvalue(), stderr.getvalue()

    def test_parser_accepts_command_options_and_rejects_empty_message_ids(self):
        parser = gmail_tool.build_parser()
        arguments = parser.parse_args(
            [
                "search",
                "--query",
                "from:reports@example.com",
                "--max-results",
                "5",
                "--download",
                "--outdir",
                "downloads",
                "--json",
                "--save",
                "saved.json",
            ]
        )

        self.assertEqual(arguments.command, "search")
        self.assertEqual(arguments.max_results, 5)
        self.assertTrue(arguments.download)
        self.assertEqual(arguments.outdir, "downloads")
        self.assertTrue(arguments.json)
        self.assertEqual(arguments.save, "saved.json")
        self.assertEqual(gmail_tool.parse_message_ids("first, third"), ["first", "third"])
        with self.assertRaises(ValueError):
            gmail_tool.parse_message_ids("first,,third")

    @patch("gmail_tool.credential_status", return_value={"authenticated": False})
    def test_status_returns_credential_state_without_constructing_service(
        self, credential_status: MagicMock
    ):
        with patch("gmail_tool.GmailService") as service_class:
            exit_code, stdout, stderr = self.run_cli(["status"])

        self.assertEqual(exit_code, 0)
        self.assertEqual(stdout, "authenticated: False\n")
        self.assertEqual(stderr, "")
        credential_status.assert_called_once_with()
        service_class.assert_not_called()

    @patch("gmail_tool.GmailService")
    @patch("gmail_tool.get_credentials")
    def test_labels_lists_service_labels(self, get_credentials: MagicMock, service_class: MagicMock):
        service_class.return_value.list_labels.return_value = [
            {"id": "INBOX", "name": "Inbox", "type": "system"}
        ]

        exit_code, stdout, stderr = self.run_cli(["labels", "--json"])

        self.assertEqual(exit_code, 0)
        self.assertEqual(
            json.loads(stdout), [{"id": "INBOX", "name": "Inbox", "type": "system"}]
        )
        self.assertEqual(stderr, "")
        get_credentials.assert_called_once_with()
        service_class.return_value.list_labels.assert_called_once_with()

    @patch("gmail_tool.GmailService")
    @patch("gmail_tool.get_credentials")
    def test_service_warnings_write_to_stderr(
        self, _get_credentials: MagicMock, service_class: MagicMock
    ):
        def list_labels():
            service_class.call_args.kwargs["warning_handler"]("Rate limit reached; retrying (1/3).")
            return []

        service_class.return_value.list_labels.side_effect = list_labels

        exit_code, stdout, stderr = self.run_cli(["labels"])

        self.assertEqual(exit_code, 0)
        self.assertEqual(stdout, "")
        self.assertEqual(stderr, "[WARN] Rate limit reached; retrying (1/3).\n")

    @patch("gmail_tool.GmailService")
    @patch("gmail_tool.get_credentials")
    def test_search_json_downloads_results_and_writes_optional_save_file(
        self, get_credentials: MagicMock, service_class: MagicMock
    ):
        service = service_class.return_value
        service.search_messages.return_value = [{"id": "first"}, {"id": "second"}]
        service.download_attachments.side_effect = [
            [{"path": "output/a.pdf", "size": 1}],
            [],
        ]

        with tempfile.TemporaryDirectory() as tempdir:
            save_path = Path(tempdir) / "nested" / "results.json"
            exit_code, stdout, stderr = self.run_cli(
                [
                    "search",
                    "--query",
                    "has:attachment",
                    "--download",
                    "--outdir",
                    "downloads",
                    "--json",
                    "--save",
                    str(save_path),
                ]
            )

            self.assertEqual(exit_code, 0)
            self.assertEqual(stderr, "")
            self.assertEqual(json.loads(stdout), [{"id": "first"}, {"id": "second"}])
            self.assertEqual(json.loads(save_path.read_text(encoding="utf-8")), [{"id": "first"}, {"id": "second"}])

        get_credentials.assert_called_once_with()
        service.search_messages.assert_called_once_with("has:attachment", 10)
        self.assertEqual(
            service.download_attachments.call_args_list[0].args,
            ("first", Path("downloads")),
        )

    @patch("gmail_tool.GmailService")
    @patch("gmail_tool.get_credentials")
    def test_read_accepts_multiple_ids_and_outputs_json(
        self, get_credentials: MagicMock, service_class: MagicMock
    ):
        service_class.return_value.get_message.side_effect = [
            {"id": "first", "body": "one"},
            {"id": "second", "body": "two"},
        ]

        exit_code, stdout, stderr = self.run_cli(
            ["read", "--message-id", "first, second", "--json"]
        )

        self.assertEqual(exit_code, 0)
        self.assertEqual(stderr, "")
        self.assertEqual(json.loads(stdout), [{"id": "first", "body": "one"}, {"id": "second", "body": "two"}])
        self.assertEqual(service_class.return_value.get_message.call_args_list[1].args, ("second",))
        get_credentials.assert_called_once_with()

    @patch("gmail_tool.GmailService")
    @patch("gmail_tool.get_credentials")
    def test_download_passes_each_message_id_to_service(
        self, get_credentials: MagicMock, service_class: MagicMock
    ):
        service_class.return_value.download_attachments.side_effect = [[{"path": "a.pdf", "size": 1}], []]

        exit_code, stdout, stderr = self.run_cli(
            ["download", "--message-id", "first,second", "--outdir", "downloads"]
        )

        self.assertEqual(exit_code, 0)
        self.assertEqual(
            stdout,
            "id: first\nattachments: [{'path': 'a.pdf', 'size': 1}]\nid: second\nattachments: []\n",
        )
        self.assertEqual(stderr, "")
        get_credentials.assert_called_once_with()
        self.assertEqual(
            service_class.return_value.download_attachments.call_args_list[1].args,
            ("second", Path("downloads")),
        )

    @patch("gmail_tool.GmailService")
    @patch("gmail_tool.get_credentials")
    def test_bare_save_writes_generated_command_path(
        self, _get_credentials: MagicMock, service_class: MagicMock
    ):
        service_class.return_value.get_message.return_value = {"id": "message-1"}

        with tempfile.TemporaryDirectory() as tempdir:
            previous_directory = os.getcwd()
            os.chdir(tempdir)
            try:
                with patch("gmail_tool.datetime", FixedDatetime):
                    exit_code, _stdout, stderr = self.run_cli(
                        ["read", "--message-id", "message-1", "--save"]
                    )
            finally:
                os.chdir(previous_directory)

            saved = Path(tempdir) / "output/read-20260727-123456.json"
            self.assertEqual(exit_code, 0)
            self.assertEqual(stderr, "")
            self.assertTrue(saved.exists())
            self.assertEqual(json.loads(saved.read_text(encoding="utf-8")), [{"id": "message-1"}])

    @patch("gmail_tool.get_credentials", side_effect=GoogleAuthError("credentials unavailable"))
    def test_invalid_message_ids_fail_before_authentication(self, get_credentials: MagicMock):
        exit_code, stdout, stderr = self.run_cli(["read", "--message-id", "first,,second"])

        self.assertEqual(exit_code, 1)
        self.assertEqual(stdout, "")
        self.assertEqual(
            stderr, "[ERROR] --message-id must contain non-empty comma-separated IDs\n"
        )
        get_credentials.assert_not_called()

    def test_required_argument_errors_use_validation_exit_code_and_error_format(self):
        exit_code, stdout, stderr = self.run_cli(["read"])

        self.assertEqual(exit_code, 1)
        self.assertEqual(stdout, "")
        self.assertTrue(stderr.startswith("[ERROR] "))
        self.assertIn("--message-id", stderr)

    @patch("gmail_tool.get_credentials", side_effect=GoogleAuthError("token invalid"))
    def test_authentication_errors_use_exit_code_two(self, _get_credentials: MagicMock):
        exit_code, stdout, stderr = self.run_cli(["auth"])

        self.assertEqual(exit_code, 2)
        self.assertEqual(stdout, "")
        self.assertEqual(stderr, "[ERROR] token invalid\n")

    @patch(
        "gmail_tool.get_credentials",
        side_effect=GoogleAuthError("browser callback failed"),
    )
    def test_oauth_browser_failure_uses_authentication_error_boundary(
        self, _get_credentials: MagicMock
    ):
        exit_code, stdout, stderr = self.run_cli(["auth"])

        self.assertEqual(exit_code, 2)
        self.assertEqual(stdout, "")
        self.assertEqual(stderr, "[ERROR] browser callback failed\n")

    @patch("gmail_tool.GmailService")
    @patch("gmail_tool.get_credentials")
    def test_gmail_api_errors_use_exit_code_three(
        self, _get_credentials: MagicMock, service_class: MagicMock
    ):
        service_class.return_value.list_labels.side_effect = HttpError(
            MagicMock(status=500), b'{"error": "failure"}'
        )

        exit_code, stdout, stderr = self.run_cli(["labels"])

        self.assertEqual(exit_code, 3)
        self.assertEqual(stdout, "")
        self.assertTrue(stderr.startswith("[ERROR]"))

    @patch("gmail_tool.GmailService")
    @patch("gmail_tool.get_credentials")
    def test_filesystem_errors_use_exit_code_four(
        self, _get_credentials: MagicMock, service_class: MagicMock
    ):
        service_class.return_value.get_message.return_value = {"id": "message-1"}

        with patch("gmail_tool.Path.write_text", side_effect=OSError("disk full")):
            exit_code, stdout, stderr = self.run_cli(
                ["read", "--message-id", "message-1", "--save", "result.json"]
            )

        self.assertEqual(exit_code, 4)
        self.assertEqual(stdout, "")
        self.assertEqual(stderr, "[ERROR] disk full\n")

    @patch("gmail_tool.run_command", side_effect=RuntimeError("unexpected failure"))
    def test_unexpected_errors_use_exit_code_one_without_traceback(self, _run_command: MagicMock):
        exit_code, stdout, stderr = self.run_cli(["status"])

        self.assertEqual(exit_code, 1)
        self.assertEqual(stdout, "")
        self.assertEqual(stderr, "[ERROR] unexpected failure\n")


if __name__ == "__main__":
    unittest.main()
