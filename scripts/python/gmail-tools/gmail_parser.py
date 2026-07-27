import base64
from pathlib import Path


def decode_body_data(data: str) -> str:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding).decode("utf-8", errors="replace")


def safe_filename(filename: str) -> str:
    basename = Path(filename).name
    if basename in {"", ".", ".."}:
        return "attachment"
    return basename


def parse_message_payload(payload: dict[str, object]) -> dict[str, object]:
    headers = {
        str(header.get("name", "")): str(header.get("value", ""))
        for header in payload.get("headers", [])
        if isinstance(header, dict)
    }
    plain_text: list[str] = []
    html_text: list[str] = []
    attachments: list[dict[str, object]] = []

    def visit(part: dict[str, object]) -> None:
        body = part.get("body", {})
        body_data = body.get("data") if isinstance(body, dict) else None
        attachment_id = body.get("attachmentId") if isinstance(body, dict) else None
        mime_type = str(part.get("mimeType", ""))
        filename = str(part.get("filename", ""))

        if filename or attachment_id is not None:
            attachments.append(
                {
                    "filename": safe_filename(filename),
                    "attachment_id": attachment_id,
                    "mime_type": mime_type,
                    "size": body.get("size") if isinstance(body, dict) else None,
                    "data": body_data,
                }
            )
        elif isinstance(body_data, str):
            if mime_type == "text/plain":
                plain_text.append(decode_body_data(body_data))
            elif mime_type == "text/html":
                html_text.append(decode_body_data(body_data))

        parts = part.get("parts", [])
        if isinstance(parts, list):
            for child in parts:
                if isinstance(child, dict):
                    visit(child)

    visit(payload)
    return {
        "headers": headers,
        "body": "\n".join(plain_text or html_text),
        "attachments": attachments,
    }
