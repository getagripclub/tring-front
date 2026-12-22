"""Notify Discord about completed mobile releases without downloading artifacts."""

import json
import os
import re
import sys
import urllib.error
import urllib.request

REPO = "getagripclub/tring-front"
WORKFLOWS = {
    "iOS TestFlight release": (
        "iOS TestFlight", "ios", "Sign, archive, and upload to App Store Connect"
    ),
    "Android Play internal release": (
        "Android Google Play 내부 테스트", "android", "Upload only to Play internal testing"
    ),
}
WEBHOOK = re.compile(
    r"https://discord\.com/api/webhooks/[0-9]{17,22}/[A-Za-z0-9_-]+"
    r"(?:\?thread_id=[0-9]{17,22})?"
)


def trusted_run(event):
    run = event.get("workflow_run") or {}
    if (
        event.get("action") != "completed"
        or (event.get("repository") or {}).get("full_name") != REPO
        or (run.get("head_repository") or {}).get("full_name") != REPO
        or run.get("event") != "push"
        or run.get("head_branch") != "main"
        or run.get("name") not in WORKFLOWS
        or type(run.get("id")) is not int
        or type(run.get("run_attempt")) is not int
        or run["id"] <= 0
        or run["run_attempt"] <= 0
    ):
        return None
    return run


def format_result(run, jobs):
    platform, job_name, upload_name = WORKFLOWS[run["name"]]
    by_name = {job["name"]: job for job in jobs}
    job = by_name.get(job_name)
    plan = by_name.get("release-plan", {})
    if not job or job.get("conclusion") == "skipped":
        if plan.get("conclusion") not in {"failure", "timed_out"}:
            return None
        result = "배포 준비 실패 (업로드 안 됨)"
    else:
        upload = next((step for step in job.get("steps", []) if step["name"] == upload_name), {})
        success_step = upload if job_name == "ios" else next(
            (step for step in job.get("steps", []) if step["name"] == "Confirm new Play internal upload"), {}
        )
        if success_step.get("conclusion") == "success":
            result = "스토어 업로드 성공"
        elif job.get("conclusion") == "cancelled":
            result = "배포 취소 (업로드 성공 미확인)"
        elif job.get("conclusion") in {"failure", "timed_out", "action_required"}:
            result = "스토어 업로드 실패" if upload.get("conclusion") == "failure" else "배포 실패 (업로드 성공 미확인)"
        else:
            return None
    url = f"https://github.com/{REPO}/actions/runs/{run['id']}/attempts/{run['run_attempt']}"
    return {"content": f"[Tring] {platform}: {result}\n{url}", "allowed_mentions": {"parse": []}}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def request_json(request):
    opener = urllib.request.build_opener(NoRedirect())
    with opener.open(request, timeout=8) as response:
        return json.load(response)


def main():
    with open(os.environ["GITHUB_EVENT_PATH"], encoding="utf-8") as event:
        run = trusted_run(json.load(event))
    if run is None:
        return
    url = (
        f"https://api.github.com/repos/{REPO}/actions/runs/{run['id']}"
        f"/attempts/{run['run_attempt']}/jobs?per_page=100"
    )
    response = request_json(urllib.request.Request(url, headers={
        "Authorization": f"Bearer {os.environ['GH_TOKEN']}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }))
    if response["total_count"] != len(response["jobs"]):
        raise ValueError("Unexpected job count")
    payload = format_result(run, response["jobs"])
    if payload is None:
        print("No upload outcome to report.")
        return
    webhook = os.getenv("TRING_MOBILE_DEPLOY_DISCORD_WEBHOOK_URL", "")
    if not WEBHOOK.fullmatch(webhook):
        raise ValueError("Invalid or missing webhook")
    separator = "&" if "?" in webhook else "?"
    request_json(urllib.request.Request(
        f"{webhook}{separator}wait=true",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "Tring-GitHub-Actions"},
        method="POST",
    ))
    print("Discord accepted mobile deployment notice.")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        # Exceptions can include a credential-bearing URL. Never print them.
        print("Mobile deployment notification failed.", file=sys.stderr)
        sys.exit(1)
