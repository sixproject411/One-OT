import base64
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from googleapiclient.errors import HttpError

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from gmail_service import GmailService


class GmailServiceTests(unittest.TestCase):
    def make_service(
        self, api: MagicMock, warning_handler: MagicMock | None = None
    ) -> GmailService:
        with patch("gmail_service.build", return_value=api):
            if warning_handler is None:
                return GmailService(MagicMock())
            return GmailService(MagicMock(), warning_handler=warning_handler)

    def test_search_caps_total_results_across_pages_and_reads_metadata(self):
        api = MagicMock()
        messages = api.users.return_value.messages.return_value
        messages.list.return_value.execute.side_effect = [
            {
                "messages": [{"id": "first"}, {"id": "second"}],
                "nextPageToken": "next-page",
            },
            {"messages": [{"id": "third"}]},
        ]
        messages.get.return_value.execute.side_effect = [
            {"id": "first", "payload": {"headers": []}},
            {"id": "second", "payload": {"headers": []}},
            {"id": "third", "payload": {"headers": []}},
        ]

        results = self.make_service(api).search_messages("label:inbox", 3)

        self.assertEqual([result["id"] for result in results], ["first", "second", "third"])
        self.assertEqual(messages.list.call_count, 2)
        self.assertEqual(messages.get.call_count, 3)
        self.assertEqual(
            messages.get.call_args.kwargs,
            {
                "userId": "me",
                "id": "third",
                "format": "metadata",
                "metadataHeaders": ["From", "To", "Subject", "Date"],
            },
        )

    def test_retries_rate_limit_http_errors(self):
        api = MagicMock()
        messages = api.users.return_value.messages.return_value
        response = MagicMock(status=429)
        messages.get.return_value.execute.side_effect = [
            HttpError(response, b'{"error": {"message": "slow down"}}'),
            {"id": "message-1", "payload": {"headers": []}},
        ]

        with patch("gmail_service.time.sleep") as sleep:
            result = self.make_service(api).get_message("message-1")

        self.assertEqual(result["id"], "message-1")
        self.assertEqual(messages.get.return_value.execute.call_count, 2)
        sleep.assert_called_once()

    def test_reports_rate_limit_retries_to_warning_handler(self):
        api = MagicMock()
        messages = api.users.return_value.messages.return_value
        response = MagicMock(status=429)
        messages.get.return_value.execute.side_effect = [
            HttpError(response, b'{"error": {"message": "slow down"}}'),
            {"id": "message-1", "payload": {"headers": []}},
        ]
        warning_handler = MagicMock()

        with patch("gmail_service.time.sleep"):
            self.make_service(api, warning_handler).get_message("message-1")

        warning_handler.assert_called_once_with("Rate limit reached; retrying (1/3).")

    def test_download_attachment_uses_numbered_collision_names(self):
        api = MagicMock()
        messages = api.users.return_value.messages.return_value
        encoded = base64.urlsafe_b64encode(b"contents").decode().rstrip("=")
        messages.get.return_value.execute.return_value = {
            "id": "message-1",
            "payload": {
                "headers": [],
                "parts": [
                    {
                        "mimeType": "application/pdf",
                        "filename": "report.pdf",
                        "body": {"data": encoded, "size": 8},
                    }
                ],
            },
        }

        with tempfile.TemporaryDirectory() as tempdir:
            outdir = Path(tempdir)
            (outdir / "report.pdf").write_bytes(b"existing")

            downloaded = self.make_service(api).download_attachments("message-1", outdir)

            self.assertEqual(downloaded, [{"path": str(outdir / "report (2).pdf"), "size": 8}])
            self.assertEqual((outdir / "report (2).pdf").read_bytes(), b"contents")

    def test_download_attachment_skips_dangling_symlink_output_name(self):
        api = MagicMock()
        messages = api.users.return_value.messages.return_value
        encoded = base64.urlsafe_b64encode(b"contents").decode().rstrip("=")
        messages.get.return_value.execute.return_value = {
            "id": "message-1",
            "payload": {
                "headers": [],
                "parts": [
                    {
                        "mimeType": "application/pdf",
                        "filename": "report.pdf",
                        "body": {"data": encoded, "size": 8},
                    }
                ],
            },
        }

        with tempfile.TemporaryDirectory() as tempdir:
            outdir = Path(tempdir)
            symlink = outdir / "report.pdf"
            symlink.symlink_to(outdir / "missing-target.pdf")

            downloaded = self.make_service(api).download_attachments("message-1", outdir)

            self.assertTrue(symlink.is_symlink())
            self.assertEqual(downloaded, [{"path": str(outdir / "report (2).pdf"), "size": 8}])
            self.assertEqual((outdir / "report (2).pdf").read_bytes(), b"contents")

    def test_download_attachment_skips_symlink_to_existing_external_file(self):
        api = MagicMock()
        messages = api.users.return_value.messages.return_value
        encoded = base64.urlsafe_b64encode(b"contents").decode().rstrip("=")
        messages.get.return_value.execute.return_value = {
            "id": "message-1",
            "payload": {
                "headers": [],
                "parts": [
                    {
                        "mimeType": "application/pdf",
                        "filename": "report.pdf",
                        "body": {"data": encoded, "size": 8},
                    }
                ],
            },
        }

        with tempfile.TemporaryDirectory() as tempdir:
            directory = Path(tempdir)
            outdir = directory / "output"
            outdir.mkdir()
            external_target = directory / "external-report.pdf"
            external_target.write_bytes(b"external contents")
            symlink = outdir / "report.pdf"
            symlink.symlink_to(external_target)

            downloaded = self.make_service(api).download_attachments("message-1", outdir)

            self.assertTrue(symlink.is_symlink())
            self.assertEqual(external_target.read_bytes(), b"external contents")
            self.assertEqual(downloaded, [{"path": str(outdir / "report (2).pdf"), "size": 8}])
            self.assertTrue((outdir / "report (2).pdf").is_file())
            self.assertFalse((outdir / "report (2).pdf").is_symlink())
            self.assertEqual((outdir / "report (2).pdf").read_bytes(), b"contents")

    def test_attachment_write_retries_when_exclusive_create_collides(self):
        with tempfile.TemporaryDirectory() as tempdir:
            outdir = Path(tempdir)
            with patch.object(
                Path, "open", autospec=True, side_effect=[FileExistsError, MagicMock()]
            ) as open_file:
                path = GmailService._write_attachment(outdir, "report.pdf", b"contents")

        self.assertEqual(path, outdir / "report (2).pdf")
        self.assertEqual(
            [call.args[0].name for call in open_file.call_args_list],
            ["report.pdf", "report (2).pdf"],
        )


if __name__ == "__main__":
    unittest.main()
