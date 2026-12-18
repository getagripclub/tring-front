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

## CI와 CDN 웹 번들

PR(초안 포함)과 `main` push에서 프론트 테스트, Expo 타입 검사, 앱 모드 웹 빌드를 실행합니다. GitHub Actions의 `tring-cdn-<commit SHA>` 산출물은 업로드 가능한 정적 사이트입니다. CI는 CDN에 자동 게시하지 않고 Cloudflare 권한이나 비밀값도 필요로 하지 않습니다.

CDN 구조:

- `/version.json`: 현재 Git 커밋 SHA 하나를 담은 manifest. `Cache-Control: no-store`.
- `/releases/<SHA>/`: 해당 SHA의 HTML과 해시가 붙은 JS·CSS. SHA 경로를 다시 쓰지 않고 장기 캐시합니다.
- `/`, `/ddays` 등: 기존 웹 경로를 유지합니다. 루트 HTML은 현재 SHA 아래의 정적 파일을 참조합니다.

새 환경은 [Cloudflare Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) 프로젝트로 만들면 사용자 도메인 없이 `https://<프로젝트>.pages.dev`를 사용할 수 있습니다. 검증된 Actions 산출물을 풀어 `index.html`, `version.json`, `releases/`, `_headers`가 폴더 최상단에 함께 있는 상태로 업로드합니다. `version.json`과 정적 파일은 한 배포에서 같이 전환하고, Cloudflare에 `version.json`을 강제 캐시하는 규칙을 추가하지 않습니다. `404.html`을 추가하지 않아 직접 접근한 디데이 경로는 Pages의 SPA fallback을 사용합니다. [캐시 헤더 안내](https://developers.cloudflare.com/pages/configuration/headers/)

첫 테스트 이후 업데이트할 때는 예전 WebView가 참조하는 번들을 당장 지우지 않습니다. 앞서 보존한 CDN 폴더를 네 번째 인자로 주면 이전 버전을 함께 포함하는 새 업로드 폴더를 만들 수 있습니다. 같은 SHA의 내용은 바꾸지 말고, 롤백은 이전 Pages 배포로 전환합니다.

```sh
SHA="$(git rev-parse HEAD)"
VITE_TRING_MODE=app pnpm --filter tring-web build --base="/releases/${SHA}/"
node scripts/package-cdn.mjs "$SHA" web/dist .cdn /path/to/previous-cdn
```

테스트용 네이티브 빌드에는 `EXPO_PUBLIC_WEB_URL=https://<프로젝트>.pages.dev`와 `EXPO_PUBLIC_TRING_WEB_BUNDLES=true`를 넣습니다. 첫 로드 때 manifest를 읽고, 이미 열린 화면은 포그라운드나 탭 재선택 시 변경을 확인합니다. 새 버전이 있어도 작성 중인 화면을 강제로 새로고침하지 않습니다. 저장 후 **새 버전 열기**를 누르거나 다음 앱 실행에서 새 번들을 받습니다. manifest가 없거나 응답하지 않으면 기존 웹 주소로 시작합니다. 실제 API 주소는 별도 HTTPS `EXPO_PUBLIC_API_URL` 설정이 필요합니다.

## 앱 아이콘과 시작 화면

[웹 아이콘 사용 규칙](.agents/skills/tring-architecture/references/overview.md#웹-아이콘과-이미지)과 [앱 아이콘 원본 및 스토어별 파일](mobile/assets/README.md)을 확인하세요. 원본을 교체하면 macOS에서 `pnpm --filter tring-mobile icons:export`를 실행하고 `node --test mobile/tests/icons.test.mjs`로 검사합니다. 홈 화면 아이콘과 시작 화면 변경은 앱을 다시 빌드해야 반영됩니다.

## 웹 개발

```sh
pnpm --filter tring-web dev
```

`pnpm --filter tring-web build`는 타입 검사 후 정적 배포 파일을 `web/dist/`에 만듭니다. `pnpm --filter tring-web preview`로 빌드 결과를 확인할 수 있습니다. [공통 스타일](web/src/styles.css)의 대표색은 청록 `#005D52`이며 Pretendard Variable은 웹과 같은 출처에서 제공합니다.

| 모드 | 실행 조건 | 일정과 디데이 |
| --- | --- | --- |
| 기본 개발 | `VITE_TRING_MODE` 없이 `dev` 실행 | 로컬 MSW로 예시 데이터를 조회·등록·수정·삭제합니다. |
| 기본 미리보기 | `VITE_TRING_MODE` 없이 `build` 실행 | API 요청 없이 달력과 날짜 계산을 확인합니다. |
| 앱 모드 | `VITE_TRING_MODE=app`으로 `dev` 또는 `build` 실행 | [앱 로그인](#앱-로그인) 후 HTTPS API로 계정별 데이터를 조회·등록·수정·삭제합니다. |

웹 홈을 열면 서울 기준 오늘이 선택된 월간 달력이 표시됩니다. 1900년 1월부터 2100년 12월까지 이동할 수 있습니다. 이전 달이나 다음 달로 이동하면 그 달의 1일을 선택합니다. 선택일은 두 겹 나이테, 오늘은 밑줄로 표시합니다. 큰 글씨에서 공간이 부족하면 나이테를 날짜 아래로 옮깁니다. **오늘**을 누르면 서울 기준 오늘로 돌아갑니다.

기본 개발과 로그인한 앱 모드에서 달력은 월별 일정을 조회합니다. 날짜 아래 표시는 범례의 모양과 색으로 구분합니다. 날짜를 선택해 일정을 확인하고 디데이 항목을 누르면 상세가 열립니다. 돌아오면 달력에서 고른 날짜가 유지됩니다. 조회에 실패하면 **다시 시도**를 누릅니다.

선택한 날짜에서 **디데이 추가**를 열면 그 날짜가 기준일로 입력됩니다. 제목은 앞뒤 공백을 제외하고 1~100자, 기준일은 1900년 1월 1일부터 2100년 12월 31일까지 허용합니다. **미리보기**를 누르면 서울 기준 오늘과의 날짜 차이를 확인합니다.

**저장**을 누르면 이전 화면으로 돌아갑니다. 달력에서는 저장한 날짜가 선택되고, 목록에서는 등록한 디데이의 상세 링크가 잠시 표시됩니다. 저장 결과를 확인할 수 없으면 입력값이 유지됩니다. 중복 등록을 피하려면 목록을 확인한 뒤 **다시 시도**를 누릅니다. 기본 미리보기에서는 저장하지 않고 날짜 차이만 확인할 수 있습니다.

**디데이 목록**은 날짜순으로 20건씩 조회합니다. 다음 페이지가 있으면 **더보기**를 누릅니다. 상세를 열고 돌아오면 목록 위치와 선택한 링크의 초점이 유지됩니다. 조회가 실패하면 **다시 시도**로 해당 요청을 다시 보낼 수 있습니다. 목록의 **디데이 추가**는 서울 기준 오늘을 기준일로 채웁니다.

상세의 **수정**을 누르면 기존 제목과 날짜로 입력 화면을 엽니다. **취소**나 뒤로 가기를 누르면 변경 없이 상세로 돌아갑니다. **저장**하면 바뀐 상세를 확인할 수 있습니다. 기준일을 다른 달로 옮기면 이전 달에서 사라지고 새 달의 일정에 나타납니다. 기존 기록의 기준일이 입력 범위를 벗어나면 허용된 날짜로 바꾼 뒤 저장합니다.

상세의 **삭제**를 누르고 제목을 확인한 뒤 **삭제하기**를 누릅니다. 삭제하면 항목을 열었던 달력이나 목록으로 돌아갑니다. 상세 주소로 직접 들어왔다면 목록으로 돌아갑니다. 확인창에서 **취소**, Escape 또는 Android 뒤로 가기를 누르면 삭제 요청을 보내지 않습니다.

주소로 상세를 직접 열면 목록을 거치지 않고 해당 UUID만 조회합니다. 기본 개발 모드에서만 `/ddays/verification`과 `/ddays/calendar-review`가 예시 상세로 연결됩니다. 기본 미리보기는 조회 요청을 보내지 않고 목록은 비어 있으며 상세는 찾을 수 없다고 표시합니다.

### 개발용 API

기본 개발 모드에서는 웹 개발 명령이 같은 컴퓨터에 MSW 서버를 함께 띄웁니다. 브라우저와 iOS·Android WebView는 같은 Vite 주소를 열면 개발 서버 메모리의 데이터를 공유합니다. 앱을 다시 열어도 서버는 유지되고, Vite를 재시작하면 기본 예시로 초기화됩니다. 서비스 워커 등록이나 추가 포트 연결은 필요 없습니다.

다음 주소는 [로컬 딥링크 확인](#로컬에서-딥링크-확인)에서 쓰는 포트 기준입니다.

```sh
curl 'http://localhost:4173/api/schedules?year=2026&month=12'
curl 'http://localhost:4173/api/ddays?page=0&size=1'
curl 'http://localhost:4173/api/ddays/6f1b1c3e-8a0d-4e2a-9c3b-1d2e3f4a5b6c'
```

웹 화면 주소는 `/ddays`, 데이터 요청은 `/api/ddays`입니다. Vite가 `/api`를 떼고 MSW에 전달하고, 등록하지 않은 요청은 로컬에서 404로 종료됩니다. 등록한 디데이는 같은 개발 서버를 쓰는 다른 기기에서 다시 조회할 때 보입니다. Vite를 재시작하면 등록한 항목은 사라집니다. 정적 배포 파일에는 MSW와 예시가 포함되지 않습니다.

`node --test web/tests/api.test.mjs`는 각 테스트에서 별도 MSW 핸들러를 만들어 개발 중인 서버와 독립적으로 실행합니다.

## 모바일 개발

앱의 하단 탭은 **달력**과 **디데이** 두 개입니다. iOS 26 이상에서는 Liquid Glass, 그 이전 iOS에서는 기본 시스템 탭, Android에서는 Material 탭을 사용합니다. 디데이 추가는 각 화면 안에서 열고 로그인·상세·추가·수정 중에는 탭을 숨깁니다. Android에서 목록의 시스템 뒤로 가기는 달력 탭을 엽니다. 브라우저와 기존 앱에서는 달력의 **디데이 목록** 링크를 사용합니다.

탭을 적용하려면 새 모바일 빌드와 웹을 함께 사용하세요. Android 탭 아이콘은 앱에 포함된 벡터 리소스입니다. 웹 서버는 `/ddays`로 직접 요청해도 `index.html`을 반환해야 합니다.

iOS는 Xcode와 CocoaPods, Android는 JDK 21과 Android SDK가 필요합니다. 사용할 플랫폼의 명령으로 개발 빌드를 설치합니다.

```sh
pnpm --filter tring-mobile ios
pnpm --filter tring-mobile android
```

개발 빌드가 설치된 기기에서는 `pnpm --filter tring-mobile start`로 Metro를 실행합니다. 개발용 앱 식별자는 `com.example.tring`, URL 스킴은 `tring-dev`입니다.

앱이 열 웹 주소는 `mobile/.env`의 `EXPO_PUBLIC_WEB_URL`로 설정합니다. 배포 빌드에는 HTTPS 주소를 설정합니다.

### iOS 디데이 위젯

1. 위젯 확장을 포함한 iOS 앱과 새 웹을 엽니다. [로컬 개발 서버](#로컬에서-딥링크-확인)에서는 웹과 앱의 모드를 모두 비우고 개발 빌드에 `EXPO_PUBLIC_WEB_URL=http://localhost:4173`을 설정합니다. 로그인할 때는 아래의 앱 모드 설정을 따릅니다.
2. 디데이 상세에서 **위젯에 표시**를 누릅니다. 다른 디데이를 선택하면 이 기기의 모든 트링 위젯이 새 항목을 표시합니다. **위젯에서 해제**를 누르면 선택을 지웁니다.
3. iPhone의 위젯 갤러리에서 **트링 디데이**를 추가합니다. 홈 화면에는 소형, 잠금 화면에는 직사각형 또는 원형을 추가할 수 있습니다. 세 위젯에는 같은 디데이 한 건이 표시됩니다. 위젯을 누르면 해당 디데이 상세가 열립니다.

일수는 서울 날짜를 기준으로 계산합니다. 위젯은 앱에 저장된 제목과 기준일을 사용하며 서버를 직접 조회하지 않습니다. 이 기기에서 선택한 항목을 수정·삭제하거나 로그아웃하면 앱이 갱신을 요청합니다. 실제 반영 시점은 iOS가 결정합니다.

실기기에서는 Xcode의 `app`과 `DdayWidget`에 같은 개발 팀과 App Group을 지정하고 각 번들 ID의 서명 프로파일에 권한을 반영하세요. 개발용 번들 ID는 `com.example.tring`과 `com.example.tring.DdayWidget`이며 공유 그룹은 `group.com.example.tring`입니다. 그룹을 변경하면 [앱 기본 권한](mobile/ios/app/app.entitlements), [Apple 로그인 권한](mobile/ios/app/apple.entitlements), [확장 권한](mobile/ios/DdayWidget/DdayWidget.entitlements), [공유 파일 위치](mobile/ios/DdayWidget/WidgetDday.swift)를 함께 바꿉니다. [위젯 검증 방법](.agents/skills/tring-architecture/references/verification.md#ios-디데이-위젯-검증)

### 앱 로그인

기본 개발 서버는 MSW를 사용합니다. 모드가 없는 정적 빌드는 데이터 요청이 차단된 미리보기입니다. 실제 로그인 경로를 확인하려면 웹과 앱의 모드를 모두 `app`으로 설정합니다. 일반 브라우저에서는 앱으로 열라는 안내가 표시됩니다.

1. [모바일 환경 변수 예시](mobile/.env.example)를 참고해 `mobile/.env.local`에 `EXPO_PUBLIC_TRING_MODE=app`, `EXPO_PUBLIC_WEB_URL`, `EXPO_PUBLIC_API_URL`과 사용할 제공자의 값을 설정합니다. API는 개발 중에도 HTTPS 주소를 사용합니다. 경로 접두사는 허용하며 쿼리, 해시, 사용자 정보는 제외합니다. 설정되지 않은 제공자는 로그인할 수 없습니다.
2. 웹 개발 서버를 `VITE_TRING_MODE=app pnpm --filter tring-web dev --host 127.0.0.1 --port 4173 --strictPort`로 실행합니다. 개발 빌드에서 `EXPO_PUBLIC_WEB_URL=http://localhost:4173`을 사용할 수 있습니다. Android는 `adb reverse tcp:4173 tcp:4173`을 연결합니다. 배포용 웹은 `VITE_TRING_MODE=app pnpm --filter tring-web build`로 만듭니다.
3. 위의 `ios` 또는 `android` 명령으로 앱을 다시 빌드합니다. 두 명령은 먼저 `pnpm --filter tring-mobile auth:configure`를 실행합니다. Xcode나 Gradle에서 Debug를 직접 빌드할 때도 같은 환경에서 이 명령을 먼저 실행하세요. [설정 스크립트](mobile/scripts/auth-config.mjs)는 Expo의 환경 변수 로딩 순서를 사용하고 콜백 스킴과 서명 권한 파일 경로만 `mobile/.env.native`에 기록합니다. 이 파일은 커밋하지 않습니다. 저장소의 iOS·Android 프로젝트를 사용하며 SDK 설정이 바뀌면 Metro도 다시 시작합니다. [Expo 환경 변수 로딩 순서](https://docs.expo.dev/guides/environment-variables/#using-multiple-env-files-to-define-separate-environments)

| 제공자 | 콘솔과 앱 설정 | 백엔드 설정 |
| --- | --- | --- |
| [Google](https://react-native-google-signin.github.io/docs/setting-up/expo) | 두 플랫폼에 `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`를 설정합니다. iOS는 번들 ID에 맞는 `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`로 역순 URL 스킴을 만듭니다. Android는 패키지와 빌드 서명 인증서의 SHA-1을 등록합니다. | `OAUTH_GOOGLE_CLIENT_IDS`에 허용할 토큰의 대상 클라이언트 ID를 등록합니다. |
| [Apple](https://github.com/invertase/react-native-apple-authentication#android) | iOS는 App ID와 서명 프로파일에서 Sign in with Apple을 켜고 `EXPO_PUBLIC_APPLE_IOS_ENABLED=true`로 설정합니다. Android는 연결된 Services ID와 등록한 HTTPS 반환 주소를 각각 `EXPO_PUBLIC_APPLE_SERVICE_ID`, `EXPO_PUBLIC_APPLE_REDIRECT_URI`에 설정합니다. SDK가 앱 안에서 반환 폼을 처리합니다. | `OAUTH_APPLE_CLIENT_IDS`에 iOS 번들 ID와 Android용 Services ID를 등록합니다. |
| [카카오](https://rnkakao.mjstudio.net) | 카카오 로그인을 활성화하고 iOS 번들 ID, Android 패키지와 키 해시를 등록합니다. `EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY`로 `kakao{네이티브 앱 키}://oauth` 콜백을 구성합니다. | `OAUTH_KAKAO_CLIENT_IDS`에 REST API 키를 등록합니다. |
| [네이버](https://github.com/crossplatformkorea/react-native-naver-login) | 모바일 앱의 패키지와 iOS URL 스킴을 등록합니다. `EXPO_PUBLIC_NAVER_CLIENT_ID`, `EXPO_PUBLIC_NAVER_MOBILE_CLIENT_SECRET`, `EXPO_PUBLIC_NAVER_IOS_SCHEME`을 사용합니다. 스킴의 기본값은 `tring-naver`입니다. | `OAUTH_NAVER_CLIENT_IDS`에 클라이언트 ID를 등록합니다. |

**모바일 번들에 포함된 값은 추출할 수 있습니다.** 네이버 SDK 초기화에는 모바일 앱 전용 Client Secret이 필요합니다. 서버 전용 비밀키를 사용하지 마세요. 실제 키를 저장소, 웹 환경 변수, 로그에 남기지 않습니다.

앱은 [백엔드 인증 계약](https://github.com/getagripclub/tring-backend/blob/main/README.md#accounts)에 따라 `POST /auth/oauth/{provider}`로 Google·Apple의 ID 토큰 또는 카카오·네이버의 액세스 토큰을 교환합니다. Apple에는 요청별 nonce와 제공된 이름을 함께 보냅니다. 로그인과 세션 복원 시 `GET /users/me`로 계정을 확인합니다. 트링 액세스 토큰은 앱 메모리에 두고 리프레시 토큰만 [SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)에 저장합니다. API 기준 주소별로 저장 키를 구분합니다. 주소 정보 없이 저장한 이전 버전의 토큰은 전송하지 않으므로 처음 한 번 다시 로그인합니다.

### Release 설정과 버전

Release를 빌드할 환경에서 `pnpm --filter tring-mobile auth:configure --release`로 네이티브 설정을 준비한 뒤 Xcode Archive 또는 Gradle Release를 실행합니다. Xcode를 Dock에서 열 때는 빌드에서도 읽을 수 있도록 모바일 설정 파일에 공개 환경 변수를 둡니다. 빌드에서 `app` 모드, HTTPS 웹·API 주소, 해당 플랫폼의 로그인 수단, 적용된 OAuth 콜백과 iOS 권한 파일을 확인합니다.

Android Release는 소스 변경 없이 공개 환경 변수만 바꾸는 경우에도 최신 값이 포함되도록 JavaScript 번들을 매번 생성합니다.

`mobile/app.json`의 `expo.version`, `expo.ios.buildNumber`, `expo.android.versionCode`에 표시 버전과 플랫폼별 빌드 번호를 기록합니다. Android는 이 값을 사용합니다. iOS는 Xcode의 Marketing Version과 Current Project Version으로 Info.plist를 채우므로 버전을 올릴 때 Xcode 설정도 맞춥니다. Release 빌드는 Xcode의 버전과 Bundle ID가 Expo 설정과 일치하는지 검사합니다.

### Android Release 서명

업로드 키 파일은 저장소 밖에 보관하고 아래 값을 빌드 셸이나 CI 비밀 변수로 주입합니다.

| 환경 변수 | 값 |
| --- | --- |
| `TRING_ANDROID_KEYSTORE` | JKS 또는 PKCS12 키 저장소의 절대 경로 |
| `TRING_ANDROID_KEYSTORE_PASSWORD` | 키 저장소 암호 |
| `TRING_ANDROID_KEY_ALIAS` | 업로드 키 별칭 |
| `TRING_ANDROID_KEY_PASSWORD` | 업로드 키 암호 |

`(cd mobile/android && ./gradlew :app:bundleRelease)`로 AAB를 빌드합니다. Release는 서명 설정을 검사하며, 누락된 항목이 있으면 빌드를 중단합니다. Debug는 기존 개발용 서명을 사용합니다. 암호나 키 저장소 경로를 확인할 때는 빌드 로그와 명령 기록에 값이 남지 않게 합니다.

`keytool -printcert -jarfile mobile/android/app/build/outputs/bundle/release/app-release.aab`의 SHA-256 지문을 Play Console의 **업로드 키 인증서**와 대조합니다. Google·카카오에 스토어 설치본을 등록할 때는 Play Console의 **앱 서명 키 인증서**를 사용합니다. [Play App Signing](https://developer.android.com/studio/publish/app-signing#app-signing-google-play)

개발용 인증서를 조회하려면 `TRING_ANDROID_KEYSTORE`와 `TRING_ANDROID_KEY_ALIAS`를 해제한 셸에서 `:app:signingReport`를 실행합니다.

### 계정별 일정과 로그아웃

로그인하면 원래 화면으로 돌아갑니다. 달력과 목록에서 계정의 일정을 조회하고 디데이를 등록·수정·삭제할 수 있습니다. 이 모드에서는 설치 앱이 HTTPS 요청과 인증을 담당합니다. 웹은 세션을 구분하는 임시 ID, 표시할 사용자 정보와 일정 데이터만 받습니다. 앱과 웹 모두 `app` 모드이고 브리지의 `auth`와 `api` 기능을 지원해야 합니다.

앱을 다시 열면 저장된 리프레시 토큰으로 `POST /auth/refresh`를 한 번 호출합니다. 동시에 여러 요청이 만료돼도 갱신 한 건을 공유하고 매번 새 토큰으로 교체합니다. 서버가 401로 거절한 요청만 갱신 후 한 번 다시 보냅니다. 전송 결과가 불확실한 저장은 목록을 확인한 뒤 직접 재시도하세요.

복원 중 연결이 끊기면 **다시 시도** 또는 **이 기기에서 로그아웃**을 선택합니다. 토큰이 만료됐거나 교체한 토큰을 안전하게 저장할 수 없으면 다시 로그인합니다. 홈의 **내 계정**에서 **로그아웃**을 누르면 이 기기의 로그인 정보와 화면 캐시를 비우고 `POST /auth/logout`으로 현재 기기의 리프레시 토큰을 폐기합니다. 네트워크가 끊기면 기기에서 먼저 로그아웃되며 서버 폐기는 확인할 수 없습니다. 다른 기기는 그대로 로그인된 상태입니다.

[로그인 검증 방법](.agents/skills/tring-architecture/references/verification.md#앱-로그인-검증)과 [계정별 API 검증 방법](.agents/skills/tring-architecture/references/verification.md#세션과-계정별-api-검증)을 참고하세요.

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

기본 개발 모드에서 평소 사용하는 데이터와 섞이지 않도록 별도 포트에 새 개발 서버를 실행합니다. 다음 예시는 비어 있는 4174 포트를 사용합니다. Expo 개발 빌드와 Maestro가 필요합니다.

```sh
pnpm --filter tring-web dev --host 127.0.0.1 --port 4174 --strictPort
```

다른 터미널에서 `EXPO_PUBLIC_WEB_URL=http://localhost:4174 pnpm --filter tring-mobile start`로 Metro를 시작합니다. Android는 `adb reverse tcp:4174 tcp:4174`를 연결합니다. 개발 빌드에서 해당 Metro 서버를 선택하고 **앱 연결됨**을 확인합니다.

Maestro에서 `com.example.tring`을 열고 12월 18일 등록 → 다음 해 1월 8일로 수정 → 앱 재실행 후 날짜 확인 → 삭제 → 앱 재실행 후 삭제 확인 순서로 테스트합니다. 한 흐름이 끝날 때까지 Vite와 Metro는 계속 실행합니다. 기기별 조건과 기대 결과는 [검증 가이드](.agents/skills/tring-architecture/references/verification.md#maestro로-등록부터-삭제까지-확인)를 참고하세요.
