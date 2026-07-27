# Gmail API CLI Design

## Goal

Provide a standalone Python CLI for quick Gmail email lookup, reading message content, and downloading attachments.

## Scope

- Location: `scripts/python/gmail-tools/`
- Authentication: OAuth 2.0 Desktop app credentials
- Access scope: `https://www.googleapis.com/auth/gmail.readonly`
- Commands: `auth`, `status`, `labels`, `search`, `read`, `download`
- Output: plain terminal output, optional JSON output, optional saved JSON result
- Dependencies installed in existing `scripts/python/venv/`

## Architecture

`gmail_tool.py` owns argument parsing, command dispatch, output formatting, and exit codes. `gmail_auth.py` owns credential loading, OAuth flow, refresh, and token persistence. `gmail_service.py` owns Gmail API requests, pagination, retries, message summaries, and attachment downloads. `gmail_parser.py` recursively traverses MIME payloads to decode bodies and identify attachments.

## File Boundaries

| File | Responsibility |
| --- | --- |
| `gmail_tool.py` | CLI commands, formatting, JSON writing, error-to-exit-code mapping |
| `gmail_auth.py` | OAuth credentials and auth status |
| `gmail_service.py` | Gmail resource calls, retry policy, search/read/download operations |
| `gmail_parser.py` | MIME header, text body, and attachment parsing |
| `.gitignore` | Exclude credentials, generated token, and downloads |
| `README.md` | Cloud setup, installation, commands, and Gmail query examples |

## CLI Contract

| Command | Required arguments | Behavior |
| --- | --- | --- |
| `auth` | None | Starts OAuth browser flow when required and writes `token.json` |
| `status` | None | Reports whether usable Gmail credentials exist |
| `labels` | None | Lists accessible Gmail labels |
| `search` | `--query` | Lists email metadata; supports `--max-results`, `--json`, `--save`, `--download`, and `--outdir` |
| `read` | `--message-id` | Prints one full message; supports `--json` and `--save` |
| `download` | `--message-id` | Downloads all attachments from one or more comma-separated IDs into `--outdir` |

`--max-results` defaults to 10 and caps total returned search summaries. `--outdir` defaults to `output/` relative to current working directory. `--save` accepts an optional path; when no path is supplied, the command writes a timestamped JSON file under `output/`.

## Data Flow

1. CLI command requests valid credentials from `gmail_auth.get_credentials()`.
2. Service constructs Gmail v1 client and calls `users.messages.list`, `users.messages.get`, labels, or attachment endpoints.
3. Search fetches metadata only for each result; read/download fetch full payloads.
4. Parser recursively traverses multipart MIME nodes. Plain text body is preferred; HTML is fallback. Attachments contain non-empty filename and attachment ID or inline body data.
5. CLI prints result, writes requested JSON, and returns documented exit status.

## Reliability and Security

- Never commit `credentials.json` or `token.json`.
- Read-only scope prevents modifying, sending, deleting, or labeling messages.
- Retry Gmail 429 and rate-limit 403 errors up to three total attempts using exponential backoff with jitter.
- Use 0 success, 1 unexpected/general error, 2 authentication error, 3 Gmail API error, and 4 filesystem error.
- Attachment filename handling must prevent path traversal and preserve duplicate files by adding numeric suffixes.

## Verification

- Add focused `unittest` tests for recursive MIME parsing and filename handling. Tests must make no network calls.
- Run Python unit tests with existing repository venv.
- Run `--help` command to validate CLI parser without credentials.
- Manually validate OAuth/search only after a user supplies real Google Cloud OAuth credentials.
