# TRING

커밋 메시지와 변경 범위는 [커밋 규칙](.agents/skills/tring-architecture/references/commits.md)을 따른다.

## 구현 순서와 PR 연결

- 여러 이슈를 구현할 때는 의존성과 우선순위를 먼저 확인하고 필요한 선행 작업부터 순서대로 하나씩 구현한다.
- 서로 의존하는 작업의 PR은 Stacked Pull Request로 연결한다. 첫 PR의 base는 작업 대상 브랜치로 두고, 후속 PR의 base는 직접 의존하는 선행 PR의 브랜치로 지정한다.

## GitHub 이슈 작업과 리뷰

1. **`first-issue` — 우선 구현.** 사용자가 이슈에 `first-issue`를 붙이고 구현을 요청하면 에이전트가 해당 이슈를 우선 작업한다.
2. **`need-review` — 코드 리뷰.** 구현과 1차 테스트를 완료하면 PR을 제출한다. PR 제출 후 연결된 이슈에 `need-review`를 추가하고 `first-issue`를 제거한다. 이슈에 `need-review`가 있으면 서브에이전트에게 PR 코드 리뷰를 맡긴다. 주 에이전트는 리뷰 결과를 확인하고 필요한 수정을 반영한 뒤 수정한 부분을 검증한다.
3. **`review-complete` — 사용자 최종 확인 대기.** 구현, 테스트, 리뷰와 필요한 수정의 검증이 끝나 사용자의 최종 확인만 남으면 이슈에 `review-complete`를 추가하고 `need-review`를 제거한다.
