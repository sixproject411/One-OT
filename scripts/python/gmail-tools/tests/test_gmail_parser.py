import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from gmail_parser import parse_message_payload, safe_filename


class GmailParserTests(unittest.TestCase):
    def test_parses_nested_plain_text_and_attachment(self):
        payload = {
            "headers": [{"name": "Subject", "value": "Report"}],
            "mimeType": "multipart/mixed",
            "parts": [
                {
                    "mimeType": "multipart/alternative",
                    "parts": [
                        {"mimeType": "text/html", "body": {"data": "PGI-SGVsbG88L2I-"}},
                        {"mimeType": "text/plain", "body": {"data": "SGVsbG8"}},
                    ],
                },
                {
                    "mimeType": "application/pdf",
                    "filename": "report.pdf",
                    "body": {"attachmentId": "attachment-1", "size": 42},
                },
            ],
        }

        parsed = parse_message_payload(payload)

        self.assertEqual(parsed["headers"]["Subject"], "Report")
        self.assertEqual(parsed["body"], "Hello")
        self.assertEqual(parsed["attachments"][0]["filename"], "report.pdf")
        self.assertEqual(parsed["attachments"][0]["attachment_id"], "attachment-1")
        self.assertEqual(parsed["attachments"][0]["mime_type"], "application/pdf")
        self.assertEqual(parsed["attachments"][0]["size"], 42)

    def test_uses_html_when_plain_text_is_unavailable(self):
        payload = {
            "mimeType": "multipart/alternative",
            "parts": [
                {"mimeType": "text/html", "body": {"data": "PGI-SGVsbG88L2I-"}},
            ],
        }

        parsed = parse_message_payload(payload)

        self.assertEqual(parsed["body"], "<b>Hello</b>")

    def test_collects_empty_name_attachment_with_metadata_and_inline_data(self):
        payload = {
            "mimeType": "multipart/mixed",
            "parts": [
                {
                    "mimeType": "image/png",
                    "filename": "",
                    "body": {
                        "attachmentId": "inline-image-1",
                        "size": 7,
                        "data": "cGF5bG9hZA",
                    },
                },
            ],
        }

        parsed = parse_message_payload(payload)

        self.assertEqual(
            parsed["attachments"],
            [
                {
                    "filename": "attachment",
                    "attachment_id": "inline-image-1",
                    "mime_type": "image/png",
                    "size": 7,
                    "data": "cGF5bG9hZA",
                }
            ],
        )

    def test_safe_filename_removes_path_components(self):
        self.assertEqual(safe_filename("../../report.xlsx"), "report.xlsx")


if __name__ == "__main__":
    unittest.main()
