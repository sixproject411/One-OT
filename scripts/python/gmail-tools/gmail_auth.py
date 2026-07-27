from pathlib import Path

from google.auth.exceptions import GoogleAuthError
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow

SCOPES = ["https://www.googleapis.com/auth/gmail.readonly"]
MODULE_DIR = Path(__file__).resolve().parent
CREDENTIALS_FILE = MODULE_DIR / "credentials.json"
TOKEN_FILE = MODULE_DIR / "token.json"


def get_credentials() -> Credentials:
    """Load, refresh, or authorize credentials stored beside this module."""
    try:
        credentials: Credentials | None = None
        if TOKEN_FILE.exists():
            credentials = Credentials.from_authorized_user_file(TOKEN_FILE, SCOPES)

        if credentials and credentials.valid:
            return credentials

        if credentials and credentials.expired and credentials.refresh_token:
            credentials.refresh(Request())
        else:
            flow = InstalledAppFlow.from_client_secrets_file(CREDENTIALS_FILE, SCOPES)
            credentials = flow.run_local_server(port=0)
    except Exception as error:
        raise GoogleAuthError(str(error)) from error

    TOKEN_FILE.write_text(credentials.to_json(), encoding="utf-8")
    return credentials


def credential_status() -> str:
    """Return credential availability without starting an OAuth browser flow."""
    if not TOKEN_FILE.exists():
        return "credentials-required"

    try:
        credentials = Credentials.from_authorized_user_file(TOKEN_FILE, SCOPES)
    except (OSError, ValueError):
        return "credentials-required"

    if credentials.valid:
        return "authenticated"
    return "token-expired"
