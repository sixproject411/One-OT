# Gmail Tools

Python CLI to search, read, list labels, and download Gmail attachments. All operations use scope `https://www.googleapis.com/auth/gmail.readonly`. The tool cannot send, delete, label, or modify email.

Run all commands from the repository root with the vendored virtual environment: `scripts/python/venv/bin/python`.

## Set Up Google Cloud

1. Open [Google Cloud Console](https://console.cloud.google.com/), create a new project or select an existing one.
2. Open **APIs and Services > Library**, search **Gmail API**, then click **Enable**.
3. Open **APIs and Services > OAuth consent screen** and configure the consent screen. Fill app information. For `External` apps in testing mode, add the Gmail account you will use under **Test users**.
4. Open **APIs and Services > Credentials > Create Credentials > OAuth client ID**. Select **Desktop app**, name it as needed, then create the client.
5. Download the OAuth client JSON, name it `credentials.json`, and place it beside `gmail_tool.py`:

   ```text
   scripts/python/gmail-tools/credentials.json
   ```

## Installation and Authentication

Use repository virtual environment with Google API dependencies available:

```bash
scripts/python/venv/bin/python -c "import google.auth, googleapiclient"
```

Start OAuth in a browser. After you approve, the token saves to `scripts/python/gmail-tools/token.json`.

```bash
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py auth
```

Check status without opening a browser:

```bash
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py status
```

Status values: `authenticated`, `token-expired`, or `credentials-required`. An expired token with a refresh token refreshes automatically when you run a command that needs the API.

## Commands

List all Gmail labels:

```bash
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py labels
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py labels --json
```

Search up to five emails and show metadata:

```bash
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py search -q "from:admin@otgroup.co.id has:attachment" --max-results 5
```

`search` accepts `-q`/`--query`, `--max-results` (default `10`), `-d`/`--download` to download attachments, and `-o`/`--outdir` (default `output`) for the download target.

Read one email or several comma-separated IDs:

```bash
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py read -m MESSAGE_ID --json
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py read -m ID_FIRST,ID_SECOND
```

Download all attachments from one email or several IDs into a target folder:

```bash
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py download -m MESSAGE_ID -o ./downloads
```

## JSON and Saving

`labels`, `search`, and `read` support `-j`/`--json`. `search` and `read` also support `-s`/`--save [PATH]`:

```bash
# JSON to terminal
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py search -q "is:unread" --json

# Save to a specific path, still print to terminal
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py read -m MESSAGE_ID --save ./results/email.json

# Without PATH, auto-save to output/search-YYYYMMDD-HHMMSS.json
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py search -q "label:inbox" --save
```

## Gmail Search Operators

Use Gmail search syntax for `-q`/`--query`:

| Operator | Example |
| --- | --- |
| Sender | `from:admin@otgroup.co.id` |
| Subject | `subject:"production report"` |
| After date | `after:2026/07/01` |
| Before date | `before:2026/08/01` |
| Has attachment | `has:attachment` |
| Attachment name | `filename:report.xlsx` |
| Unread | `is:unread` |
| Label | `label:inbox` |

Combine operators, for example `from:admin@otgroup.co.id has:attachment filename:xlsx`. `after:` and `before:` use midnight PST boundaries unless you use epoch timestamps. Account for time zone when you filter report dates.

## Security

- OAuth scope is `gmail.readonly` only. Do not change scope without approved need.
- `credentials.json` holds OAuth client identity and `token.json` holds account access tokens. Do not send, upload, share, or commit either file. Both appear in `scripts/python/gmail-tools/.gitignore`.
- Store JSON results and attachments in a safe location. `output/` is also gitignored.
- Downloads save attachments as local files. Filenames get sanitized and collisions get numbered, but still inspect files before you open or execute them.

## Troubleshooting

| Symptom | Common cause and fix |
| --- | --- |
| `credentials-required` or file not found | Ensure the OAuth file is named `credentials.json` and sits in `scripts/python/gmail-tools/`. Run `auth` again. |
| Browser OAuth denies access or `access_denied` | Confirm Gmail API is enabled, consent screen is configured, and the account is listed as a test user when the External app is still in Testing. |
| Invalid token or scope changed | Delete only `scripts/python/gmail-tools/token.json`, then run `auth` to create new authorization. Do not delete `credentials.json`. |
| API error `403`, `429`, or rate limit | Verify Gmail API is enabled for the correct project. The tool retries `429` and certain `403` up to three times. Wait and retry when it still fails. |
| Network, timeout, or DNS error | Check internet, proxy, VPN, or firewall, then retry. Gmail API and OAuth endpoints must be reachable. |
| `ModuleNotFoundError` | Run the install command above with `scripts/python/venv/bin/python`, not system Python. |
