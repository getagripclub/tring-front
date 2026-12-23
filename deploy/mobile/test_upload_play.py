"""Contract tests for Play edit order; no network or Google credentials."""
from io import BytesIO
import json
import os
from pathlib import Path
import runpy
import tempfile
import unittest
from unittest.mock import patch

SCRIPT = Path(__file__).with_name("upload-play.py")


class PlayInternalUploadTest(unittest.TestCase):
    def run_upload(self, existing_codes, uploaded=43):
        requests = []

        def fake_urlopen(request, timeout):
            path = request.full_url.removeprefix("https://androidpublisher.googleapis.com")
            requests.append((request.method, path, request.data))
            expected = path.rsplit("/", 1)[-1]
            if expected == "edits":
                result = {"id": "e1"}
            elif expected == "internal" and request.method == "GET":
                result = {"releases": [{"versionCodes": existing_codes}]}
            elif expected.startswith("bundles?"):
                result = {"versionCode": uploaded}
            else:
                result = {}
            return BytesIO(json.dumps(result).encode())

        with tempfile.TemporaryDirectory() as tmp:
            signed = Path(tmp) / "app.aab"
            signed.write_bytes(b"fake-signed-aab")
            output = Path(tmp) / "github-output"
            with patch.dict(os.environ, {
                "ANDROID_PACKAGE": "club.getagrip.tring",
                "ANDROID_VERSION_CODE": "43",
                "ANDROID_AAB_PATH": str(signed),
                "PLAY_ACCESS_TOKEN": "test",
                "GITHUB_OUTPUT": str(output),
            }), patch("urllib.request.urlopen", fake_urlopen):
                try:
                    runpy.run_path(str(SCRIPT))
                except RuntimeError as exc:
                    self.error = str(exc)
            self.github_output = output.read_text() if output.exists() else ""
        return requests

    def setUp(self):
        self.error = None

    def test_upload_commits_only_internal_track(self):
        reqs = self.run_upload(["42"])
        self.assertIsNone(self.error)
        self.assertEqual([r[0] for r in reqs], ["POST", "GET", "POST", "PUT", "POST"])
        self.assertEqual(json.loads(reqs[3][2]), {
            "track": "internal",
            "releases": [{"status": "completed", "versionCodes": ["43"]}],
        })
        self.assertTrue(reqs[-1][1].endswith("/e1:commit"))
        self.assertEqual(self.github_output, "uploaded=true\n")

    def test_duplicate_or_stale_version_does_not_upload(self):
        for known in ("43", "44"):
            with self.subTest(known=known):
                self.assertEqual([r[0] for r in self.run_upload([known])], ["POST", "GET", "DELETE"])
                self.assertEqual(self.github_output, "")

    def test_unexpected_bundle_version_discards_edit(self):
        reqs = self.run_upload([], uploaded=42)
        self.assertEqual(self.github_output, "")
        self.assertIn("expected versionCode", self.error)
        self.assertEqual([r[0] for r in reqs], ["POST", "GET", "POST", "DELETE"])


if __name__ == "__main__":
    unittest.main()
