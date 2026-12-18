"""Prepare and validate an asset-only Cloudflare Pages release."""
import json
from pathlib import Path
import re
import sys


MAX_FILES = 20_000
MAX_ASSET = 25 * 1024 * 1024
WARN_ASSET = 20 * 1024 * 1024
WARN_FILES = 16_000
HEADERS = """/*
  X-Robots-Tag: noindex
/
  Cache-Control: no-store
/index.html
  Cache-Control: no-store
/ddays*
  Cache-Control: no-store
/version.json
  Cache-Control: no-store
/assets/*
  Cache-Control: public, max-age=31536000, immutable
"""


def prepare(root, sha):
    if not re.fullmatch(r"[0-9a-f]{40}", sha):
        raise ValueError("Expected a full Git SHA")
    if not root.is_dir() or root.is_symlink():
        raise ValueError("Static build directory is missing or invalid")
    excluded = {"_headers", "version.json"}
    for entry in root.rglob("*"):
        relative = entry.relative_to(root)
        if entry.is_symlink() or any(part.startswith(".") for part in relative.parts):
            raise ValueError("Symbolic links and hidden files are not deployment assets")
        if any(part in {"_worker.js", "functions", "_routes.json", "mockServiceWorker.js", "404.html"} for part in relative.parts):
            raise ValueError("Bundle must contain only static SPA assets")
        if not entry.is_dir() and not entry.is_file():
            raise ValueError("Unexpected non-regular file")
    entry = re.search(r'\bsrc="(/assets/[A-Za-z0-9._-]+[.]js)"', (root / "index.html").read_text())
    if entry is None or not (root / entry[1].lstrip("/")).is_file():
        raise ValueError("The built app entry script is missing")
    files = [p for p in root.rglob("*") if p.is_file() and p.relative_to(root).as_posix() not in excluded]
    file_count = len(files) + len(excluded)
    if file_count > MAX_FILES:
        raise ValueError("Bundle exceeds the free-plan file count")
    largest = 0
    for path in files:
        size = path.stat().st_size
        largest = max(largest, size)
        if size > MAX_ASSET:
            raise ValueError(f"Asset exceeds the Pages size limit: {path.relative_to(root)}")
        if size >= WARN_ASSET:
            print(f"::warning::Asset near the Pages size limit: {path.relative_to(root)}")
    if file_count >= WARN_FILES:
        print("::warning::Bundle near the Pages free-plan file count")
    (root / "_headers").write_text(HEADERS)
    (root / "version.json").write_text(json.dumps({"version": sha}) + "\n")
    print(f"Static release verified: {file_count} files, largest asset {largest:,} bytes")


if __name__ == "__main__":
    try:
        prepare(Path(sys.argv[1]), sys.argv[2])
    except (IndexError, ValueError, OSError) as exc:
        sys.exit(f"Pages build rejected: {exc}")
