import base64
import json
import random
import stat
import time
from pathlib import Path
from typing import Callable, TypeVar

from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

from gmail_parser import parse_message_payload, safe_filename

T = TypeVar("T")
METADATA_HEADERS = ["From", "To", "Subject", "Date"]


class GmailService:
    def __init__(
        self, credentials: Credentials, warning_handler: Callable[[str], None] | None = None
    ) -> None:
        self._service = build("gmail", "v1", credentials=credentials, cache_discovery=False)
        self._warning_handler = warning_handler

    def search_messages(self, query: str, max_results: int) -> list[dict[str, object]]:
        if max_results <= 0:
            return []

        results: list[dict[str, object]] = []
        page_token: str | None = None
        messages = self._service.users().messages()
        while len(results) < max_results:
            response = self._execute_with_retry(
                lambda: messages.list(
                    userId="me",
                    q=query,
                    maxResults=min(max_results, 500),
                    pageToken=page_token,
                ).execute()
            )
            for message in response.get("messages", []):
                if len(results) >= max_results:
                    break
                if not isinstance(message, dict) or not isinstance(message.get("id"), str):
                    continue
                metadata = self._execute_with_retry(
                    lambda message_id=message["id"]: messages.get(
                        userId="me",
                        id=message_id,
                        format="metadata",
                        metadataHeaders=METADATA_HEADERS,
                    ).execute()
                )
                payload = metadata.get("payload", {})
                parsed = parse_message_payload(payload if isinstance(payload, dict) else {})
                results.append(
                    {
                        "id": metadata.get("id", message["id"]),
                        "thread_id": metadata.get("threadId"),
                        "headers": parsed["headers"],
                        "snippet": metadata.get("snippet", ""),
                        "internal_date": metadata.get("internalDate"),
                    }
                )

            page_token = response.get("nextPageToken")
            if not isinstance(page_token, str) or not page_token:
                break
        return results

    def get_message(self, message_id: str) -> dict[str, object]:
        response = self._execute_with_retry(
            lambda: self._service.users().messages().get(
                userId="me", id=message_id, format="full"
            ).execute()
        )
        payload = response.get("payload", {})
        parsed = parse_message_payload(payload if isinstance(payload, dict) else {})
        return {
            "id": response.get("id", message_id),
            "thread_id": response.get("threadId"),
            "label_ids": response.get("labelIds", []),
            "snippet": response.get("snippet", ""),
            "internal_date": response.get("internalDate"),
            **parsed,
        }

    def download_attachments(self, message_id: str, outdir: Path) -> list[dict[str, object]]:
        message = self.get_message(message_id)
        outdir.mkdir(parents=True, exist_ok=True)
        downloaded: list[dict[str, object]] = []
        attachments = message.get("attachments", [])
        for attachment in attachments if isinstance(attachments, list) else []:
            if not isinstance(attachment, dict):
                continue
            encoded_data = attachment.get("data")
            if not isinstance(encoded_data, str):
                attachment_id = attachment.get("attachment_id")
                if not isinstance(attachment_id, str):
                    continue
                response = self._execute_with_retry(
                    lambda: self._service.users()
                    .messages()
                    .attachments()
                    .get(userId="me", messageId=message_id, id=attachment_id)
                    .execute()
                )
                encoded_data = response.get("data")
            if not isinstance(encoded_data, str):
                continue

            data = self._decode_attachment_data(encoded_data)
            path = self._write_attachment(
                outdir, safe_filename(str(attachment.get("filename", ""))), data
            )
            downloaded.append({"path": str(path), "size": len(data)})
        return downloaded

    def list_labels(self) -> list[dict[str, str]]:
        response = self._execute_with_retry(
            lambda: self._service.users().labels().list(userId="me").execute()
        )
        labels = response.get("labels", [])
        return [
            {
                "id": str(label.get("id", "")),
                "name": str(label.get("name", "")),
                "type": str(label.get("type", "")),
            }
            for label in labels
            if isinstance(label, dict)
        ]

    def _execute_with_retry(self, operation: Callable[[], T]) -> T:
        for attempt in range(3):
            try:
                return operation()
            except HttpError as error:
                if not self._is_rate_limit_error(error) or attempt == 2:
                    raise
                if self._warning_handler:
                    self._warning_handler(
                        f"Rate limit reached; retrying ({attempt + 1}/3)."
                    )
                time.sleep(2**attempt + random.uniform(0, 1))
        raise RuntimeError("Unreachable retry state")

    @staticmethod
    def _is_rate_limit_error(error: HttpError) -> bool:
        status = getattr(error.resp, "status", None)
        if status == 429:
            return True
        if status != 403:
            return False
        try:
            payload = json.loads(error.content.decode("utf-8"))
        except (AttributeError, UnicodeDecodeError, json.JSONDecodeError):
            return False
        reasons = payload.get("error", {}).get("errors", [])
        return any(
            isinstance(item, dict)
            and item.get("reason") in {"rateLimitExceeded", "userRateLimitExceeded"}
            for item in reasons
        )

    @staticmethod
    def _decode_attachment_data(data: str) -> bytes:
        return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))

    @staticmethod
    def _write_attachment(outdir: Path, filename: str, data: bytes) -> Path:
        source = Path(filename)
        suffix = source.suffix
        stem = source.name[: -len(suffix)] if suffix else source.name
        number = 1
        while True:
            name = filename if number == 1 else f"{stem} ({number}){suffix}"
            candidate = outdir / name
            try:
                if stat.S_ISLNK(candidate.lstat().st_mode):
                    number += 1
                    continue
            except FileNotFoundError:
                pass
            try:
                with candidate.open("xb") as attachment_file:
                    attachment_file.write(data)
                return candidate
            except FileExistsError:
                number += 1
