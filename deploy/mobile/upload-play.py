#!/usr/bin/env python3
"""Upload exactly one signed artifact to the Play internal track."""
import json
import os
from pathlib import Path
import urllib.error
import urllib.request

package = os.environ["ANDROID_PACKAGE"]
target = int(os.environ["ANDROID_VERSION_CODE"])
if package.startswith("com.example."):
    raise SystemExit("Set the final Play package ID before internal distribution")
base = "https://androidpublisher.googleapis.com"
app = f"/androidpublisher/v3/applications/{package}"
token = os.environ["PLAY_ACCESS_TOKEN"]


def api(path, method="GET", data=None, media=False):
    headers = {"Authorization": f"Bearer {token}"}
    if media:
        headers["Content-Type"] = "application/octet-stream"
    elif data is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(data).encode()
    request = urllib.request.Request(base + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=300) as response:
            body = response.read()
            return json.loads(body) if body else {}
    except urllib.error.HTTPError as exc:
        # Never log request headers, tokens, or upload bodies.
        try:
            message = json.loads(exc.read()).get("error", {}).get("message", "")
        except (ValueError, AttributeError):
            message = ""
        raise RuntimeError(f"Play API HTTP {exc.code} ({method}): {message}") from None


edit = api(f"{app}/edits", "POST", {})["id"]
scope = f"{app}/edits/{edit}"
committed = False
try:
    releases = api(f"{scope}/tracks/internal").get("releases", [])
    previous = [int(code) for release in releases for code in release.get("versionCodes", [])]
    if previous and target <= max(previous):
        print(f"No upload: internal track already has versionCode {max(previous)}")
    else:
        bundle = Path(os.environ["ANDROID_AAB_PATH"])
        with bundle.open("rb") as file:
            # urllib uses a Content-Length for bytes; only this artifact is held in memory.
            result = api(f"/upload{scope}/bundles?uploadType=media", "POST", file.read(), media=True)
        if result.get("versionCode") != target:
            raise RuntimeError("Uploaded artifact did not contain the expected versionCode")
        api(f"{scope}/tracks/internal", "PUT", {
            "track": "internal",
            "releases": [{"status": "completed", "versionCodes": [str(target)]}],
        })
        api(f"{scope}:commit", "POST", {})
        committed = True
        if output_path := os.environ.get("GITHUB_OUTPUT"):
            with Path(output_path).open("a", encoding="utf-8") as output:
                output.write("uploaded=true\n")
        print(f"Published versionCode {target} to Google Play internal testing")
finally:
    if not committed:
        try:
            api(scope, "DELETE")
        except RuntimeError:
            pass
