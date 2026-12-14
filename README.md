# 트링(TRING)

개인 달력과 디데이 앱의 프런트엔드입니다. `web/`은 독립 배포할 React·TypeScript·Vite 앱이며, `mobile/`은 iOS와 Android용 Expo SDK 58·React Native 0.88 앱입니다.

## 설치

Node.js 24.14.0과 pnpm 12.9.1을 사용합니다. `web/`과 `mobile/`의 의존성은 루트의 `pnpm-lock.yaml` 하나로 관리합니다. 아래 명령은 모두 프로젝트 루트에서 실행합니다.

```sh
nvm use
pnpm install --frozen-lockfile
pnpm -r typecheck
```

의존성을 추가할 때는 `pnpm --filter tring-web add <패키지>` 또는 `pnpm --filter tring-mobile add <패키지>`로 대상 앱을 지정합니다.

## 웹 개발

```sh
pnpm --filter tring-web dev
```

`pnpm --filter tring-web build`는 타입 검사 후 정적 배포 파일을 `web/dist/`에 만듭니다. `pnpm --filter tring-web preview`로 빌드 결과를 확인할 수 있습니다. 기본색은 `#7654B3`이며 Pretendard Variable은 웹과 같은 출처에서 제공합니다.

브라우저에서 웹 홈을 열면 서울 기준 오늘이 선택된 월간 달력이 표시됩니다. 1900년 1월부터 2100년 12월까지 이동할 수 있습니다. 이전 달이나 다음 달로 이동하면 그 달의 1일을 선택합니다. 선택일은 보라색 원, 오늘은 밑줄로 표시합니다. **오늘**을 누르면 서울 기준 오늘로 돌아갑니다.

개발 서버의 달력은 월별 일정을 조회합니다. 날짜 아래 표시는 범례의 모양과 색으로 구분합니다. 날짜를 선택해 일정을 확인하고 디데이 항목을 누르면 상세가 열립니다. 돌아오면 달력에서 고른 날짜가 유지됩니다. 조회에 실패하면 **다시 시도**를 누릅니다.

선택한 날짜에서 **디데이 추가**를 열면 그 날짜가 기준일로 입력됩니다. 제목은 앞뒤 공백을 제외하고 1~100자, 기준일은 1900년 1월 1일부터 2100년 12월 31일까지 허용합니다. **미리보기**를 누르면 서울 기준 오늘과의 날짜 차이를 확인합니다.

개발 모드에서는 **저장**을 누르면 이전 화면으로 돌아갑니다. 달력에서는 저장한 날짜가 선택되고, 목록에서는 등록한 디데이의 상세 링크가 잠시 표시됩니다. 저장 결과를 확인할 수 없으면 입력값이 유지됩니다. 중복 등록을 피하려면 목록을 확인한 뒤 **다시 시도**를 누릅니다. 정적 빌드에서는 미리보기까지만 사용할 수 있습니다.

**디데이 목록**은 개발 서버에서 날짜순으로 20건씩 조회합니다. 다음 페이지가 있으면 **더보기**를 누릅니다. 상세를 열고 돌아오면 목록 위치와 선택한 링크의 초점이 유지됩니다. 조회가 실패하면 **다시 시도**로 해당 요청을 다시 보낼 수 있습니다. 목록의 **디데이 추가**는 서울 기준 오늘을 기준일로 채웁니다.

개발 모드에서 상세의 **수정**을 누르면 기존 제목과 날짜로 입력 화면을 엽니다. **취소**나 뒤로 가기를 누르면 변경 없이 상세로 돌아갑니다. **저장**하면 바뀐 상세를 확인할 수 있습니다. 기준일을 다른 달로 옮기면 이전 달에서 사라지고 새 달의 일정에 나타납니다. 기존 기록의 기준일이 입력 범위를 벗어나면 허용된 날짜로 바꾼 뒤 저장합니다.

개발 모드에서 상세의 **삭제**를 누르고 제목을 확인한 뒤 **삭제하기**를 누릅니다. 삭제하면 항목을 열었던 달력이나 목록으로 돌아갑니다. 상세 주소로 직접 들어왔다면 목록으로 돌아갑니다. 확인창에서 **취소**, Escape 또는 Android 뒤로 가기를 누르면 삭제 요청을 보내지 않습니다.

주소로 상세를 직접 열면 목록을 거치지 않고 해당 UUID만 조회합니다. 기존 개발용 `/ddays/verification`과 `/ddays/calendar-review`도 같은 방식으로 동작합니다. 정적 빌드는 조회 요청을 보내지 않고 목록은 비어 있으며 상세는 찾을 수 없다고 표시합니다.

### 개발용 API

웹 개발 명령이 같은 컴퓨터에 MSW 서버를 함께 띄웁니다. 브라우저와 iOS·Android WebView는 같은 Vite 주소를 열면 개발 서버 메모리의 데이터를 공유합니다. 앱을 다시 열어도 서버는 유지되고, Vite를 재시작하면 기본 예시로 초기화됩니다. 서비스 워커 등록이나 추가 포트 연결은 필요 없습니다.

다음 주소는 [로컬 딥링크 확인](#로컬에서-딥링크-확인)에서 쓰는 포트 기준입니다.

```sh
curl 'http://localhost:4173/api/schedules?year=2026&month=12'
curl 'http://localhost:4173/api/ddays?page=0&size=1'
curl 'http://localhost:4173/api/ddays/6f1b1c3e-8a0d-4e2a-9c3b-1d2e3f4a5b6c'
```

웹 화면 주소는 `/ddays`, 데이터 요청은 `/api/ddays`입니다. Vite가 `/api`를 떼고 MSW에 전달하고, 등록하지 않은 요청은 로컬에서 404로 종료됩니다. 등록한 디데이는 같은 개발 서버를 쓰는 다른 기기에서 다시 조회할 때 보입니다. Vite를 재시작하면 등록한 항목은 사라집니다. 정적 배포 파일에는 MSW와 예시가 포함되지 않습니다.

`node --test web/tests/api.test.mjs`는 각 테스트에서 별도 MSW 핸들러를 만들어 개발 중인 서버와 독립적으로 실행합니다.

## 모바일 개발

iOS는 Xcode와 CocoaPods, Android는 JDK 21과 Android SDK가 필요합니다. 사용할 플랫폼의 명령으로 개발 빌드를 설치합니다.

```sh
pnpm --filter tring-mobile ios
pnpm --filter tring-mobile android
```

개발 빌드가 설치된 기기에서는 `pnpm --filter tring-mobile start`로 Metro를 실행합니다. 개발용 앱 식별자는 `com.example.tring`, URL 스킴은 `tring-dev`입니다.

앱이 열 웹 주소는 `mobile/.env`의 `EXPO_PUBLIC_WEB_URL`로 설정합니다. 배포 빌드에는 HTTPS 주소를 설정합니다.

### 로컬에서 웹뷰 확인

Expo 개발 빌드에서 `mobile/.env`에 `EXPO_PUBLIC_WEB_URL=http://localhost:4173`을 설정합니다. 서버와 웹뷰 연결을 확인할 간단한 페이지를 로컬에서 실행합니다.

```sh
tring_fixture_dir=$(mktemp -d)
printf '%s\n' '<!doctype html><meta charset="utf-8"><h1>TRING WebView</h1>' > "$tring_fixture_dir/index.html"
python3 -m http.server --bind 127.0.0.1 --directory "$tring_fixture_dir" 4173
```

iOS 시뮬레이터에서 앱을 열어 `TRING WebView`가 표시되는지 확인합니다. Android 에뮬레이터나 USB로 연결한 Android 기기에서는 앱을 열기 전에 `adb reverse tcp:4173 tcp:4173`으로 개발 머신의 포트를 연결합니다. [Android 웹뷰 로컬 서버 가이드](https://developer.android.com/develop/ui/views/layout/webapps/access-local-server)

서버를 중단한 상태에서 앱을 종료한 뒤 다시 열면 연결 실패 안내가 표시됩니다. 서버를 다시 실행하고 **다시 시도**를 눌러 같은 페이지가 열리는지 확인합니다. 검증 순서와 완료 기준은 [TRING 검증 문서](.agents/skills/tring-architecture/references/verification.md)와 [단계별 구현 계획](https://chatgpt.com/space/page_caf7373c87308191a9cf47aa03f8b27f)에서 확인할 수 있습니다.

### 로컬에서 딥링크 확인

`mobile/.env`는 앞 단계의 `EXPO_PUBLIC_WEB_URL=http://localhost:4173`을 사용합니다. 검증용 정적 서버를 중단하고 같은 포트에 트링 웹을 실행합니다.

```sh
pnpm --filter tring-web dev --host 127.0.0.1 --port 4173 --strictPort
```

앱에서 **앱 연결됨**을 확인한 뒤 `tring-dev:///ddays/verification`을 엽니다. 앱을 종료한 상태에서 링크를 열어도 웹이 준비되면 개발 예시 상세를 표시해야 합니다. Android에서는 달력 홈에서 받은 딥링크의 상세에서 시스템 뒤로 가기를 한 번 눌러 홈으로 돌아옵니다. HTTPS에 배포할 때는 `/ddays`, `/ddays/:id`, `/ddays/:id/edit`, `/dday/new`에 직접 접근해도 웹 앱의 `index.html`을 반환하도록 호스팅을 설정합니다.

### Maestro로 디데이 흐름 확인

평소 사용하는 데이터와 섞이지 않도록 별도 포트에 새 개발 서버를 실행합니다. 다음 예시는 비어 있는 4174 포트를 사용합니다. Expo 개발 빌드와 Maestro가 필요합니다.

```sh
pnpm --filter tring-web dev --host 127.0.0.1 --port 4174 --strictPort
```

다른 터미널에서 `EXPO_PUBLIC_WEB_URL=http://localhost:4174 pnpm --filter tring-mobile start`로 Metro를 시작합니다. Android는 `adb reverse tcp:4174 tcp:4174`를 연결합니다. 개발 빌드에서 해당 Metro 서버를 선택하고 **앱 연결됨**을 확인합니다.

Maestro에서 `com.example.tring`을 열고 12월 18일 등록 → 다음 해 1월 8일로 수정 → 앱 재실행 후 날짜 확인 → 삭제 → 앱 재실행 후 삭제 확인 순서로 테스트합니다. 한 흐름이 끝날 때까지 Vite와 Metro는 계속 실행합니다. 기기별 조건과 기대 결과는 [검증 가이드](.agents/skills/tring-architecture/references/verification.md#maestro로-등록부터-삭제까지-확인)를 참고하세요.
