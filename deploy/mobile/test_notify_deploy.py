import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("notify_deploy", Path(__file__).with_name("notify-deploy.py"))
notify = importlib.util.module_from_spec(spec)
spec.loader.exec_module(notify)


class NotificationTests(unittest.TestCase):
    def event(self, name="iOS TestFlight release"):
        return {
            "action": "completed",
            "repository": {"full_name": notify.REPO},
            "workflow_run": {
                "head_repository": {"full_name": notify.REPO},
                "head_branch": "main",
                "event": "push",
                "name": name,
                "id": 12345,
                "run_attempt": 2,
                "html_url": "https://untrusted.example/@everyone",
            },
        }

    def job(self, run, conclusion="success", upload="success"):
        _, name, step = notify.WORKFLOWS[run["name"]]
        return {"name": name, "conclusion": conclusion, "steps": [
            {"name": step, "conclusion": upload},
            *([{"name": "Confirm new Play internal upload", "conclusion": upload}] if name == "android" else []),
        ]}

    def test_success_for_both_platforms(self):
        for name in notify.WORKFLOWS:
            with self.subTest(name=name):
                run = notify.trusted_run(self.event(name))
                payload = notify.format_result(run, [self.job(run)])
                self.assertIn("스토어 업로드 성공", payload["content"])
                self.assertIn("/actions/runs/12345/attempts/2", payload["content"])
                self.assertNotIn("untrusted.example", payload["content"])
                self.assertEqual(payload["allowed_mentions"], {"parse": []})

    def test_green_skipped_publish_is_silent(self):
        run = notify.trusted_run(self.event())
        self.assertIsNone(notify.format_result(run, [
            {"name": "release-plan", "conclusion": "success"},
            self.job(run, "skipped", "skipped"),
        ]))

    def test_green_job_without_upload_is_not_reported_as_success(self):
        run = notify.trusted_run(self.event())
        self.assertIsNone(notify.format_result(run, [self.job(run, "success", "skipped")]))

    def test_play_already_has_version_is_silent(self):
        run = notify.trusted_run(self.event("Android Play internal release"))
        job = self.job(run)
        job["steps"][1]["conclusion"] = "skipped"
        self.assertIsNone(notify.format_result(run, [job]))

    def test_upload_failure_distinguished_from_build_failure(self):
        run = notify.trusted_run(self.event())
        self.assertIn("스토어 업로드 실패", notify.format_result(run, [
            self.job(run, "failure", "failure")
        ])["content"])
        self.assertIn("업로드 성공 미확인", notify.format_result(run, [
            self.job(run, "failure", "skipped")
        ])["content"])

    def test_release_plan_failure_does_not_claim_upload(self):
        run = notify.trusted_run(self.event())
        self.assertIn("배포 준비 실패 (업로드 안 됨)", notify.format_result(run, [
            {"name": "release-plan", "conclusion": "failure"}
        ])["content"])

    def test_running_release_cancelled(self):
        run = notify.trusted_run(self.event())
        self.assertIn("배포 취소", notify.format_result(run, [
            self.job(run, "cancelled", "cancelled")
        ])["content"])

    def test_untrusted_runs_ignored(self):
        for field, value in [
            ("head_repository", {"full_name": "fork/tring-front"}),
            ("head_branch", "feature"),
            ("event", "pull_request"),
            ("name", "Tring frontend Pages"),
            ("id", "12345/extra"),
            ("run_attempt", True),
        ]:
            with self.subTest(field=field):
                event = self.event()
                event["workflow_run"][field] = value
                self.assertIsNone(notify.trusted_run(event))


if __name__ == "__main__":
    unittest.main()
