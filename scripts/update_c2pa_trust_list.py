#!/usr/bin/env python3
"""Refresh the pinned C2PA Trust List snapshot embedded in the Rust core.

Downloads the official C2PA Trust List PEM bundle from
https://github.com/c2pa-org/conformance-public/tree/main/trust-list,
strips non-PEM comments and extraneous whitespace so the compressed WASM
binary stays small, and updates:
  - src/c2pa_trust/c2pa-trust-list.pem
  - src/c2pa_trust/snapshot.txt

Usage:
  python3 scripts/update_c2pa_trust_list.py
  python3 scripts/update_c2pa_trust_list.py --input path/to/C2PA-TRUST-LIST.pem --date 2027-01-02
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import pathlib
import re
import sys
import urllib.request

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
TRUST_DIR = REPO_ROOT / "src" / "c2pa_trust"
PEM_OUT = TRUST_DIR / "c2pa-trust-list.pem"
SNAPSHOT_OUT = TRUST_DIR / "snapshot.txt"

TRUST_LIST_URL = (
    "https://raw.githubusercontent.com/c2pa-org/conformance-public/"
    "main/trust-list/C2PA-TRUST-LIST.pem"
)
COMMITS_API_URL = (
    "https://api.github.com/repos/c2pa-org/conformance-public/"
    "commits?path=trust-list/C2PA-TRUST-LIST.pem&per_page=1"
)

CERT_BLOCK_RE = re.compile(
    r"-----BEGIN CERTIFICATE-----\s+([A-Za-z0-9+/=\s]+?)\s+-----END CERTIFICATE-----",
    re.MULTILINE,
)


def fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "aicheck-trust-list-updater/1.0"},
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read()


def fetch_latest_commit_meta() -> tuple[str, str]:
    """Return (snapshot_date_yyyy_mm_dd, commit_sha) from GitHub API."""
    try:
        raw = fetch_bytes(COMMITS_API_URL)
        commits = json.loads(raw.decode("utf-8"))
        if isinstance(commits, list) and commits:
            sha = str(commits[0].get("sha", ""))[:12]
            commit_date = (
                commits[0].get("commit", {}).get("committer", {}).get("date")
                or commits[0].get("commit", {}).get("author", {}).get("date")
                or ""
            )
            date_str = commit_date[:10] if len(commit_date) >= 10 else ""
            if date_str:
                return date_str, sha or "unknown"
    except Exception as exc:  # pragma: no cover - best-effort metadata lookup
        print(f"warning: could not query GitHub commit metadata: {exc}", file=sys.stderr)
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d"), "unknown"


def trim_pem_bundle(raw_pem: str) -> tuple[str, int]:
    """Extract only trimmed PEM certificate blocks, dropping comments and extra metadata."""
    blocks: list[str] = []
    for match in CERT_BLOCK_RE.finditer(raw_pem):
        b64 = "".join(match.group(1).split())
        if not b64:
            continue
        lines = [b64[i : i + 64] for i in range(0, len(b64), 64)]
        blocks.append(
            "-----BEGIN CERTIFICATE-----\n"
            + "\n".join(lines)
            + "\n-----END CERTIFICATE-----"
        )
    if not blocks:
        raise ValueError("No valid PEM certificate blocks found in input")
    return "\n".join(blocks) + "\n", len(blocks)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--input",
        type=pathlib.Path,
        help="Optional local PEM file instead of fetching from GitHub",
    )
    parser.add_argument(
        "--date",
        help="Override snapshot date (YYYY-MM-DD); defaults to upstream commit date",
    )
    parser.add_argument(
        "--sha",
        help="Override upstream commit SHA recorded in snapshot.txt",
    )
    args = parser.parse_args()

    if args.input:
        raw_pem = args.input.read_text(encoding="utf-8")
        snapshot_date = args.date or dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")
        commit_sha = args.sha or "local"
    else:
        raw_pem = fetch_bytes(TRUST_LIST_URL).decode("utf-8")
        api_date, api_sha = fetch_latest_commit_meta()
        snapshot_date = args.date or api_date
        commit_sha = args.sha or api_sha

    trimmed, cert_count = trim_pem_bundle(raw_pem)

    TRUST_DIR.mkdir(parents=True, exist_ok=True)
    PEM_OUT.write_text(trimmed, encoding="utf-8")
    SNAPSHOT_OUT.write_text(
        f"date={snapshot_date}\nsha={commit_sha}\ncerts={cert_count}\n",
        encoding="utf-8",
    )

    print(
        f"Updated {PEM_OUT.relative_to(REPO_ROOT)}: "
        f"{cert_count} certificates, {len(trimmed.encode('utf-8'))} bytes "
        f"(snapshot {snapshot_date}, sha {commit_sha})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
