#!/usr/bin/env bash
# Call only from a non-forced push to main in getagripclub/tring-front.
set -euo pipefail
if [[ "${GITHUB_EVENT_NAME:-}" != push || "${GITHUB_REF:-}" != refs/heads/main ||
      "${GITHUB_REPOSITORY:-}" != getagripclub/tring-front ]]; then
  echo "merged=false"
  exit 0
fi
[[ "${BEFORE:-}" =~ ^[0-9a-f]{40}$ && "${GITHUB_SHA:-}" =~ ^[0-9a-f]{40}$ ]]
# The previous main tip must be the first parent of this PR integration.
if [[ "$(git rev-parse 'HEAD^1')" != "$BEFORE" ]]; then
  echo "merged=false"
  exit 0
fi
# GitHub may return other PRs that contain the SHA. Require the PR's own
# merge commit, a non-null merged_at, and the exact target repository/branch.
prs="$(gh api --paginate --slurp "repos/$GITHUB_REPOSITORY/commits/$GITHUB_SHA/pulls")"
if jq -e --arg sha "$GITHUB_SHA" --arg repo "$GITHUB_REPOSITORY" '
  [ .[][] | select(.merged_at != null and .base.ref == "main"
    and .base.repo.full_name == $repo and .merge_commit_sha == $sha) ] | length == 1
' <<< "$prs" >/dev/null; then
  echo "merged=true"
else
  echo "merged=false"
fi
