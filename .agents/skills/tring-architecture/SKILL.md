---
name: tring-architecture
description: TRING(tring-front)의 Vite 웹과 Expo 앱의 책임, WebView 배포 경계, 단계별 검증 기준을 확인하고 갱신한다. 이 저장소의 구조 질문, 구현·리뷰, 웹과 앱 사이의 책임 변경, 검증 계획 확인에 사용한다.
---

# TRING 아키텍처

작업에 필요한 문서만 읽는다.

- 진입점, 패키지 책임, WebView 도입 계획이나 배포 경계는 [구조 문서](references/overview.md)를 확인한다.
- 실행 명령, 단계별 완료 기준, 브라우저와 기기에서 확인할 항목은 [검증 문서](references/verification.md)를 확인한다.
- 커밋 메시지와 변경 범위는 [커밋 규칙](references/commits.md)을 따른다.

문서의 현재 상태를 해당 코드와 패키지 설정에 대조한다. 책임, 동작, 검증 방법이 바뀌면 관련 문서를 함께 갱신한다. 계획된 기능은 구현 여부와 실제 기기 검증 결과를 각각 기록한다.

1차 구현 계획의 Step을 진행할 때는 해당 단계의 완료 기준과 확인 결과를 공유한다. 사용자가 확인하면 해당 항목을 완료 처리하고 다음 단계로 넘어간다. [TRING 1차 구현 계획](https://chatgpt.com/space/page_caf7373c87308191a9cf47aa03f8b27f)
