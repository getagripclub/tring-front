import io
import json
from pathlib import Path
import tarfile
import tempfile
import unittest

from receive import publish

OLD = "a" * 40
NEW = "b" * 40


def bundle(version, extra=None, broken_entry=False):
    stream = io.BytesIO()
    with tarfile.open(fileobj=stream, mode="w") as tar:
        files = {
            "./index.html": f'<script src="/releases/{version}/assets/main.js"></script>'.encode(),
            "./assets/main.js": b"console.log('Tring')",
        }
        if broken_entry:
            del files["./assets/main.js"]
        for path, content in files.items():
            member = tarfile.TarInfo(path)
            member.size = len(content)
            tar.addfile(member, io.BytesIO(content))
        if extra:
            tar.addfile(extra, io.BytesIO(b"x") if extra.size else None)
    stream.seek(0)
    return stream


class DeploymentTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        publish(self.root, f"deploy {OLD}", bundle(OLD))

    def test_promotes_new_bundle_and_keeps_previous_assets(self):
        publish(self.root, f"deploy {NEW}", bundle(NEW))
        current = self.root / "current"
        self.assertEqual(json.loads((current / "version.json").read_text()), {"version": NEW})
        self.assertTrue((self.root / f"releases/{OLD}/assets/main.js").is_file())

    def test_same_bundle_can_be_retried_but_not_overwritten(self):
        publish(self.root, f"deploy {OLD}", bundle(OLD))
        extra = tarfile.TarInfo("assets/other.js")
        extra.size = 1
        with self.assertRaisesRegex(ValueError, "immutable"):
            publish(self.root, f"deploy {OLD}", bundle(OLD, extra))

    def test_failed_bundle_preserves_active_release(self):
        with self.assertRaisesRegex(ValueError, "Entry script"):
            publish(self.root, f"deploy {NEW}", bundle(NEW, broken_entry=True))
        self.assertEqual((self.root / "current").readlink(), Path(f"releases/{OLD}"))
        self.assertFalse((self.root / f"releases/{NEW}").exists())

    def test_rejects_traversal_symlinks_and_shell_commands(self):
        bad_path = tarfile.TarInfo("../outside")
        link = tarfile.TarInfo("bad-link")
        link.type = tarfile.SYMTYPE
        link.linkname = "/etc/passwd"
        for bad in (bad_path, link):
            with self.assertRaises(ValueError):
                publish(self.root, f"deploy {NEW}", bundle(NEW, bad))
        with self.assertRaisesRegex(ValueError, "Expected a deploy command"):
            publish(self.root, f"deploy {NEW}; id", bundle(NEW))
        self.assertEqual((self.root / "current").readlink(), Path(f"releases/{OLD}"))
