#!/usr/bin/env bash
set -euo pipefail
script="$(cd "$(dirname "$0")" && pwd)/is-main-pr-merge.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/bin"
cat > "$tmp/bin/git" <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$PARENT"
MOCK
cat > "$tmp/bin/gh" <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$PR_FIXTURE"
MOCK
chmod +x "$tmp/bin/"*
export PATH="$tmp/bin:$PATH"
export BEFORE=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
export GITHUB_SHA=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
export GITHUB_EVENT_NAME=push GITHUB_REF=refs/heads/main GITHUB_REPOSITORY=getagripclub/tring-front
export PARENT="$BEFORE"
expect() {
  local expected="$1" actual
  actual="$(bash "$script")"
  [[ "$actual" == "merged=$expected" ]] || { echo "Expected $expected, got $actual"; exit 1; }
}
export PR_FIXTURE='[[{"merged_at":"2026-12-20T00:00:00Z","base":{"ref":"main","repo":{"full_name":"getagripclub/tring-front"}},"merge_commit_sha":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}]]'
expect true
GITHUB_EVENT_NAME=pull_request expect false
GITHUB_REF=refs/heads/other expect false
PARENT="$GITHUB_SHA" expect false
PR_FIXTURE='[[]]' expect false
PR_FIXTURE="${PR_FIXTURE//\"2026-12-20T00:00:00Z\"/null}" expect false
PR_FIXTURE="${PR_FIXTURE//\"main\"/\"preview\"}" expect false
PR_FIXTURE="${PR_FIXTURE//bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb/cccccccccccccccccccccccccccccccccccccccc}" expect false
echo 'PR merge guard: 8 cases passed'
