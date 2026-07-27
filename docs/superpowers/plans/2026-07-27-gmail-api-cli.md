# Gmail API CLI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a read-only Python Gmail CLI for searching, reading, exporting, and downloading email attachments.

**Architecture:** A four-module CLI separates arguments/output, OAuth credentials, Gmail API requests, and recursive MIME parsing. The tool uses Gmail's OAuth desktop flow and only the `gmail.readonly` scope.

**Tech Stack:** Python 3, argparse, unittest, Gmail API, google-api-python-client, google-auth-oauthlib.

## Global Constraints

- Create all source files under `scripts/python/gmail-tools/`.
- Use existing `scripts/python/venv/`; do not create or edit virtual environments.
- Add `google-api-python-client`, `google-auth-httplib2`, and `google-auth-oauthlib` to root `requirements.txt`.
- Gmail scope must remain exactly `https://www.googleapis.com/auth/gmail.readonly`.
- Never commit OAuth `credentials.json`, generated `token.json`, or downloaded output.
- Keep terminal output plain text; JSON remains optional with `--json`.
- No send, delete, archive, label mutation, or other Gmail write operation.

---

## Files

| Path | Responsibility |
| --- | --- |
| `requirements.txt` | Google Gmail API dependencies |
| `scripts/python/gmail-tools/gmail_parser.py` | MIME traversal, body decode, attachment metadata |
| `scripts/python/gmail-tools/gmail_auth.py` | OAuth credential load/refresh/authorization |
| `scripts/python/gmail-tools/gmail_service.py` | Gmail client, retries, search/read/download |
| `scripts/python/gmail-tools/gmail_tool.py` | CLI parser, output, file saves, exit codes |
| `scripts/python/gmail-tools/.gitignore` | Credential, token, output ignores |
| `scripts/python/gmail-tools/README.md` | Setup and command usage |
| `scripts/python/gmail-tools/tests/test_gmail_parser.py` | Offline parser unit tests |

### Task 1: Build and test MIME parser

**Files:**
- Create: `scripts/python/gmail-tools/gmail_parser.py`
- Create: `scripts/python/gmail-tools/tests/test_gmail_parser.py`

**Interfaces:**
- Produces: `parse_message_payload(payload: dict[str, object]) -> dict[str, object]`
- Produces: `safe_filename(filename: str) -> str`
- Consumed by: `gmail_service.get_message()` and `gmail_service.download_attachments()`

- [ ] **Step 1: Write failing parser tests**

```python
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

    def test_safe_filename_removes_path_components(self):
        self.assertEqual(safe_filename("../../report.xlsx"), "report.xlsx")


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run test to verify failure**

Run: `scripts/python/venv/bin/python -m unittest discover -s scripts/python/gmail-tools/tests -v`

Expected: FAIL because `gmail_parser` does not exist.

- [ ] **Step 3: Implement minimal parser**

```python
def parse_message_payload(payload: dict[str, object]) -> dict[str, object]:
    # Traverse `parts` recursively, collect headers, prefer text/plain over text/html,
    # and return attachment dictionaries containing filename, attachment_id, mime_type, size, data.
    ...
```

`decode_body_data()` must add missing Base64 padding before `base64.urlsafe_b64decode`, then decode with UTF-8 and `errors="replace"`. `safe_filename()` must use `Path(filename).name`, replace empty, `.` and `..` with `attachment`, and return a non-empty basename.

- [ ] **Step 4: Run parser tests**

Run: `scripts/python/venv/bin/python -m unittest discover -s scripts/python/gmail-tools/tests -v`

Expected: PASS, 2 tests.

### Task 2: Add OAuth credential module and Gmail service

**Files:**
- Create: `scripts/python/gmail-tools/gmail_auth.py`
- Create: `scripts/python/gmail-tools/gmail_service.py`
- Modify: `requirements.txt`

**Interfaces:**
- Consumes: `parse_message_payload(payload)` and `safe_filename(filename)`
- Produces: `get_credentials()`, `credential_status()`, `GmailService.search_messages()`, `GmailService.get_message()`, `GmailService.download_attachments()`, `GmailService.list_labels()`
- Consumed by: `gmail_tool.py`

- [ ] **Step 1: Add required dependencies**

Append exactly:

```text
google-api-python-client
google-auth-httplib2
google-auth-oauthlib
```

- [ ] **Step 2: Implement `gmail_auth.py`**

```python
SCOPES = ["https://www.googleapis.com/auth/gmail.readonly"]

def get_credentials() -> Credentials:
    """Load, refresh, or authorize credentials stored beside this module."""

def credential_status() -> str:
    """Return 'authenticated', 'credentials-required', or 'token-expired'."""
```

Store both `credentials.json` and `token.json` beside `gmail_auth.py`. Refresh an expired refreshable token with `Request()`. Start `InstalledAppFlow.from_client_secrets_file(...).run_local_server(port=0)` only when the caller invokes a command requiring credentials.

- [ ] **Step 3: Implement `gmail_service.py`**

```python
class GmailService:
    def __init__(self, credentials: Credentials) -> None: ...
    def search_messages(self, query: str, max_results: int) -> list[dict[str, object]]: ...
    def get_message(self, message_id: str) -> dict[str, object]: ...
    def download_attachments(self, message_id: str, outdir: Path) -> list[dict[str, object]]: ...
    def list_labels(self) -> list[dict[str, str]]: ...
```

Use `messages.list(q=query, maxResults=min(max_results, 500))` and stop after the requested total across pages. Fetch search metadata with `format="metadata"` and headers `From`, `To`, `Subject`, `Date`. Fetch reads/downloads with `format="full"`. Retry `HttpError` statuses 429, plus 403 reasons `rateLimitExceeded` and `userRateLimitExceeded`, for three attempts total with `2 ** attempt + random.uniform(0, 1)` seconds.

When downloading, use parser attachment `data` if supplied; otherwise fetch `attachments.get`. Resolve collisions as `name (2).ext`, `name (3).ext`. Return saved paths and byte sizes.

- [ ] **Step 4: Install dependencies in existing virtual environment**

Run: `scripts/python/venv/bin/python -m pip install -r requirements.txt`

Expected: Google client/auth packages install successfully in `scripts/python/venv/`.

### Task 3: Build CLI and offline parser verification

**Files:**
- Create: `scripts/python/gmail-tools/gmail_tool.py`
- Create: `scripts/python/gmail-tools/.gitignore`

**Interfaces:**
- Consumes: `get_credentials`, `credential_status`, and `GmailService`
- Produces: executable CLI commands `auth`, `status`, `labels`, `search`, `read`, `download`

- [ ] **Step 1: Implement CLI parser**

```python
def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Read-only Gmail API command-line tool")
    subparsers = parser.add_subparsers(dest="command", required=True)
    # auth, status, labels
    # search: -q/--query required, --max-results default 10, -d/--download,
    #         -o/--outdir default "output", -j/--json, -s/--save optional path
    # read/download: -m/--message-id required; read supports -j/-s;
    #                download supports -o/--outdir
    return parser
```

`--message-id` accepts comma-separated IDs and must reject empty segments. `search --download` downloads attachments from returned message IDs. For `--save` without path, create `output/<command>-YYYYMMDD-HHMMSS.json`; with path, create parent directory and write there.

- [ ] **Step 2: Map errors to exit codes**

Catch authentication exceptions and exit 2, Gmail `HttpError` and API errors with 3, `OSError` with 4, and other expected validation errors with 1. Print errors as `[ERROR] <message>` to stderr. Print rate-limit retries as `[WARN] ...` to stderr.

- [ ] **Step 3: Add tool-local ignore file**

```gitignore
credentials.json
token.json
output/
__pycache__/
*.pyc
```

- [ ] **Step 4: Run offline verification**

Run: `scripts/python/venv/bin/python -m unittest discover -s scripts/python/gmail-tools/tests -v`

Expected: PASS.

Run: `scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py --help`

Expected: exit code 0 and all six subcommands displayed.

### Task 4: Document Cloud setup and usage

**Files:**
- Create: `scripts/python/gmail-tools/README.md`

**Interfaces:**
- Documents: CLI from Task 3 and credentials from Task 2

- [ ] **Step 1: Document Google Cloud setup**

Include exact steps: create/select Cloud project, enable Gmail API, configure OAuth consent screen, create Desktop app OAuth client, download JSON as `credentials.json`, and place it beside `gmail_tool.py`.

- [ ] **Step 2: Document installation and examples**

Use these exact commands:

```bash
scripts/python/venv/bin/python -m pip install -r requirements.txt
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py auth
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py search -q "from:admin@otgroup.co.id has:attachment" --max-results 5
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py read -m MESSAGE_ID --json
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py download -m MESSAGE_ID -o ./downloads
```

Include query examples: `from:`, `subject:`, `after:`, `before:`, `has:attachment`, `filename:`, `is:unread`, and `label:`. State that `credentials.json` and `token.json` must remain uncommitted, and date searches use PST midnight unless epoch timestamps are supplied.

- [ ] **Step 3: Run final checks**

Run: `scripts/python/venv/bin/python -m unittest discover -s scripts/python/gmail-tools/tests -v`

Expected: PASS.

Run: `scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py --help`

Expected: exit code 0.

Run: `git status --short`

Expected: only source, tests, requirements, docs, and local `.gitignore` changes; no credentials, token, output, virtualenv, or cache artifacts.

## Plan Self-Review

- Spec coverage: Tasks 1-4 cover all commands, OAuth, Gmail read-only scope, MIME parsing, attachment download safety, terminal/JSON/file output, retries, documentation, and offline tests.
- No placeholders: Exact paths, commands, interfaces, expected outcomes, dependency names, retry conditions, and output behavior are specified.
- Interface consistency: Task 1 exports parser functions consumed by Task 2; Task 2 exports auth/service interfaces consumed by Task 3; Task 4 documents Task 3 commands.
