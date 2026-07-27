import argparse
import json
import sys
from datetime import datetime
from pathlib import Path
from typing import Sequence

from google.auth.exceptions import GoogleAuthError
from googleapiclient.errors import HttpError

from gmail_auth import credential_status, get_credentials
from gmail_service import GmailService


class ArgumentParser(argparse.ArgumentParser):
    def error(self, message: str) -> None:
        raise ValueError(message)


def build_parser() -> argparse.ArgumentParser:
    parser = ArgumentParser(description="Read-only Gmail API command-line tool")
    subparsers = parser.add_subparsers(dest="command", required=True)
    subparsers.add_parser("auth")
    subparsers.add_parser("status")

    labels = subparsers.add_parser("labels")
    labels.add_argument("-j", "--json", action="store_true")

    search = subparsers.add_parser("search")
    search.add_argument("-q", "--query", required=True)
    search.add_argument("--max-results", type=int, default=10)
    search.add_argument("-d", "--download", action="store_true")
    search.add_argument("-o", "--outdir", default="output")
    add_json_options(search)

    read = subparsers.add_parser("read")
    read.add_argument("-m", "--message-id", required=True)
    add_json_options(read)

    download = subparsers.add_parser("download")
    download.add_argument("-m", "--message-id", required=True)
    download.add_argument("-o", "--outdir", default="output")
    return parser


def add_json_options(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("-j", "--json", action="store_true")
    parser.add_argument("-s", "--save", nargs="?", const="")


def parse_message_ids(value: str) -> list[str]:
    identifiers = [message_id.strip() for message_id in value.split(",")]
    if not identifiers or any(not message_id for message_id in identifiers):
        raise ValueError("--message-id must contain non-empty comma-separated IDs")
    return identifiers


def save_json(data: object, command: str, save: str) -> Path:
    path = (
        Path(save)
        if save
        else Path("output") / f"{command}-{datetime.now():%Y%m%d-%H%M%S}.json"
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return path


def print_result(data: object, as_json: bool) -> None:
    if as_json:
        print(json.dumps(data, ensure_ascii=False))
        return
    if isinstance(data, list):
        for item in data:
            print_result(item, False)
        return
    if isinstance(data, dict):
        for key, value in data.items():
            print(f"{key}: {value}")
        return
    print(data)


def make_service() -> GmailService:
    return GmailService(
        get_credentials(),
        warning_handler=lambda message: print(f"[WARN] {message}", file=sys.stderr),
    )


def run_command(arguments: argparse.Namespace) -> tuple[object, bool, str | None]:
    message_ids = (
        parse_message_ids(arguments.message_id)
        if arguments.command in {"read", "download"}
        else []
    )
    if arguments.command == "auth":
        get_credentials()
        return "authenticated", False, None
    if arguments.command == "status":
        return credential_status(), False, None
    if arguments.command == "labels":
        return make_service().list_labels(), arguments.json, None
    if arguments.command == "search":
        if arguments.max_results <= 0:
            raise ValueError("--max-results must be greater than zero")
        service = make_service()
        results = service.search_messages(arguments.query, arguments.max_results)
        if arguments.download:
            outdir = Path(arguments.outdir)
            for result in results:
                message_id = result.get("id") if isinstance(result, dict) else None
                if isinstance(message_id, str) and message_id:
                    service.download_attachments(message_id, outdir)
        return results, arguments.json, arguments.save
    if arguments.command == "read":
        service = make_service()
        messages = [service.get_message(message_id) for message_id in message_ids]
        return messages, arguments.json, arguments.save
    if arguments.command == "download":
        service = make_service()
        outdir = Path(arguments.outdir)
        downloads = [
            {"id": message_id, "attachments": service.download_attachments(message_id, outdir)}
            for message_id in message_ids
        ]
        return downloads, False, None
    raise ValueError(f"unsupported command: {arguments.command}")


def main(argv: Sequence[str] | None = None) -> int:
    try:
        arguments = build_parser().parse_args(argv)
        result, as_json, save = run_command(arguments)
        if save is not None:
            save_json(result, arguments.command, save)
        print_result(result, as_json)
        return 0
    except GoogleAuthError as error:
        print(f"[ERROR] {error}", file=sys.stderr)
        return 2
    except HttpError as error:
        print(f"[ERROR] {error}", file=sys.stderr)
        return 3
    except OSError as error:
        print(f"[ERROR] {error}", file=sys.stderr)
        return 4
    except (TypeError, ValueError) as error:
        print(f"[ERROR] {error}", file=sys.stderr)
        return 1
    except Exception as error:
        print(f"[ERROR] {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
