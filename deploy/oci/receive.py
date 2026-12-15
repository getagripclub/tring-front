#!/usr/bin/python3
"""Restricted SSH receiver for the Tring static site; never executes received files."""
import fcntl
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import sys
import tarfile
import tempfile

MAX_ARCHIVE = 64 * 1024 * 1024
MAX_FILES = 4096
MAX_RELEASES = 20


def publish(root, command, stream):
    match = re.fullmatch(r"deploy ([0-9a-f]{40})", command)
    if not match:
        raise ValueError("Expected a deploy command with a full Git commit SHA")
    sha = match[1]
    releases = root / "releases"
    releases.mkdir(exist_ok=True)
    with (root / ".deploy.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        return publish_locked(root, releases, sha, stream)


def publish_locked(root, releases, sha, stream):
    target = releases / sha
    if not target.exists() and sum(
        1 for p in releases.iterdir() if re.fullmatch(r"[0-9a-f]{40}", p.name)
    ) >= MAX_RELEASES:
        raise ValueError("Release limit reached; safely prune inactive releases before deploying")

    with tempfile.TemporaryDirectory(prefix=".incoming-", dir=root) as temp:
        staging = Path(temp)
        archive = staging / "bundle.tar"
        digest = hashlib.sha256()
        size = 0
        with archive.open("xb") as disk:
            while chunk := stream.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_ARCHIVE:
                    raise ValueError("Bundle exceeds the deployment size limit")
                digest.update(chunk)
                disk.write(chunk)
        checksum = digest.hexdigest()
        if target.exists():
            if (target / ".archive-sha256").read_text().strip() != checksum:
                raise ValueError("A different bundle already exists for this immutable commit")
        else:
            release = staging / "release"
            release.mkdir(mode=0o755)
            extract_bundle(archive, release)
            html = (release / "index.html").read_text()
            entry = re.search(r'\bsrc="/releases/' + sha + r'/(assets/[A-Za-z0-9._-]+[.]js)"', html)
            if entry is None or not entry[1].startswith("assets/") or not (release / entry[1]).is_file():
                raise ValueError("Entry script is missing or does not match the versioned release")
            (release / "version.json").write_text(json.dumps({"version": sha}) + "\n")
            (release / ".archive-sha256").write_text(checksum + "\n")
            release.rename(target)
        link = staging / "current"
        link.symlink_to(f"releases/{sha}")
        os.replace(link, root / "current")
    return sha


def extract_bundle(archive, destination):
    with tarfile.open(archive, mode="r:") as bundle:
        for count, item in enumerate(bundle, 1):
            if count > MAX_FILES:
                raise ValueError("Too many bundle files")
            path = PurePosixPath(item.name)
            if not path.parts and item.isdir():
                continue
            if (not path.parts or path.is_absolute()
                or any(part == ".." or part.startswith(".") for part in path.parts)):
                raise ValueError("Unexpected archive path")
            out = destination.joinpath(*path.parts)
            if item.isdir():
                out.mkdir(parents=True, exist_ok=True)
            elif item.isfile() and not item.issparse():
                out.parent.mkdir(parents=True, exist_ok=True)
                data = bundle.extractfile(item)
                with data, out.open("xb") as disk:
                    shutil.copyfileobj(data, disk)
            else:
                raise ValueError("Only regular files and directories are allowed")


if __name__ == "__main__":
    os.umask(0o022)
    try:
        print(f"Published {publish(Path('/srv/tring-web'), os.environ.get('SSH_ORIGINAL_COMMAND', ''), sys.stdin.buffer)}")
    except (ValueError, OSError, tarfile.TarError) as exc:
        print(f"Deployment rejected: {exc}", file=sys.stderr)
        sys.exit(1)
