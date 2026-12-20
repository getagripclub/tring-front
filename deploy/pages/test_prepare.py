import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import prepare as pages


class PreparePagesTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        (self.root / "assets").mkdir()
        (self.root / "assets/app-HASH.js").write_text("console.log(1)")
        (self.root / "index.html").write_text('<script src="/assets/app-HASH.js"></script>')
        self.sha = "1" * 40

    def test_adds_manifest_and_cache_headers(self):
        pages.prepare(self.root, self.sha)
        self.assertEqual(json.loads((self.root / "version.json").read_text()), {"version": self.sha})
        headers = (self.root / "_headers").read_text()
        self.assertIn("/version.json\n  Cache-Control: no-store", headers)
        self.assertIn("immutable", headers)

    def test_rejects_runtime_and_symlink(self):
        worker = self.root / "_worker.js"
        worker.touch()
        with self.assertRaisesRegex(ValueError, "static SPA"):
            pages.prepare(self.root, self.sha)
        worker.unlink()
        (self.root / "alias").symlink_to("index.html")
        with self.assertRaisesRegex(ValueError, "Symbolic links"):
            pages.prepare(self.root, self.sha)

    def test_hard_limits_stop_publish(self):
        with patch.object(pages, "MAX_FILES", 1):
            with self.assertRaisesRegex(ValueError, "file count"):
                pages.prepare(self.root, self.sha)
        with patch.object(pages, "MAX_ASSET", 1):
            with self.assertRaisesRegex(ValueError, "asset|Asset"):
                pages.prepare(self.root, self.sha)
        self.assertFalse((self.root / "version.json").exists())
