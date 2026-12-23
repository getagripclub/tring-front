# TRING 구조

## 현재 구성

`tring-web`과 `tring-mobile`은 한 pnpm 워크스페이스와 루트 lockfile을 공유한다. 패키지별 명령은 해당 앱의 `package.json`에서 확인한다. [워크스페이스 설정](../../../../pnpm-workspace.yaml) · [개발 환경](../../../../README.md)

| 영역      | 진입점과 현재 상태                                                                                                                                                                                         |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `web/`    | React·TypeScript·Vite 웹 앱이다. `main.tsx`가 웹 스타일과 폰트를 연결하고, `App.tsx`가 월간 달력 홈과 디데이 목록, 상세, 입력 및 미리보기를 표시한다. [웹 진입점](../../../../web/src/main.tsx) · [App](../../../../web/src/App.tsx) |
| `mobile/` | iOS·Android용 Expo·React Native 앱이다. [네이티브 탭](../../../../mobile/src/app/_layout.tsx)이 달력과 디데이 [WebView](../../../../mobile/src/WebTab.tsx), [내정보](../../../../mobile/src/app/account.tsx)를 관리한다. [앱 패키지](../../../../mobile/package.json) · [앱 진입점](../../../../mobile/src/app/index.tsx) |

## 계획된 웹·앱 경계

- **웹**은 달력·디데이·일정 화면과 화면 안 이동을 담당한다. Vite의 정적 산출물을 앱과 독립적으로 배포하고, 같은 HTTPS 주소에서 웹 버전을 교체한다.
- **설치 앱**은 `react-native-webview`로 설정된 HTTPS 주소를 열고, 첫 연결에 실패하면 다시 시도할 수 있다. 개발 빌드는 `localhost`와 `127.0.0.1`의 HTTP 연결도 허용한다. 앱에서 로그인 SDK와 토큰을 관리한다. iOS는 디데이 위젯 확장을 포함한다. 푸시는 후속 단계에서 연결한다.
- 웹뷰 브리지는 설정한 웹 출처에서 받은 준비 메시지의 버전을 확인하고 지원 기능을 응답한다. 앱이 웹에 디데이 상세 경로를 전달하면, 웹이 경로 반영을 응답할 때까지 앱의 딥링크를 대기 상태로 둔다. Android 시스템 뒤로 가기는 상세·입력 화면에서 이전 웹 화면으로, 디데이 탭의 목록에서는 달력 탭으로 이동한다. 상세를 URL로 직접 열면 디데이 목록을 돌아갈 화면으로 사용한다. 달력 홈에서 받은 딥링크는 상세에서 달력으로 돌아간다.

## 네이티브 탭

- [Expo Router NativeTabs](https://docs.expo.dev/router/advanced/native-tabs/)의 달력은 설정된 웹 홈, 디데이는 같은 출처의 `/ddays`를 연다. 디데이 WebView는 첫 선택 때 생성한다. 탭마다 선택일·스크롤·웹 방문 기록과 QueryClient를 유지하고 네이티브 로그인 세션을 공유한다. 다시 선택된 탭은 `tab-focused`를 받아 활성 목록 또는 월별 일정을 갱신한다.
- 앱은 `app-ready`에서 `native-tabs`를 알린다. 웹은 이 기능을 확인한 뒤 중복 이동 링크를 숨기고 `navigation-state.tabBarVisible`로 달력·목록에서 탭을 표시한다. 활성 WebView만 탭 표시 여부와 Android 뒤로 가기를 제어한다. 기존 웹이 이 필드를 보내지 않으면 탭은 숨겨진다.
- 앱 로그인 모드에서만 `account-tab`을 알린다. 내정보 탭은 `nativeAuth`의 현재 사용자와 세션 ID를 사용해 닉네임·이메일을 표시하고 로그아웃한다. 세션이 끝나면 달력 탭의 로그인 화면으로 돌아간다. 이 기능이 없는 앱에서 로그인하면 웹이 달력에 내정보 링크를 표시하고 `/account`에서 기존 브리지로 로그아웃한다.
- 외부 디데이 딥링크는 달력 탭으로 전달한다. 세션이 바뀌면 각 WebView는 기존 계정의 방문 정보를 지우고 자신의 시작 경로로 돌아간다.

## iOS 디데이 위젯

- [WebTab](../../../../mobile/src/WebTab.tsx)은 iOS의 네이티브 모듈과 지원 문서를 확인해 `dday-widget` 기능을 알린다. [웹](../../../../web/src/useDdayWidget.ts)은 연결과 탭 복귀 시 선택한 UUID를 읽고, 상세 화면에서 표시·해제를 요청한다. 선택한 디데이의 상세 캐시가 갱신되면 제목과 기준일을 반영하고 삭제 성공이나 상세 404 응답에서 선택을 지운다.
- [앱](../../../../mobile/src/widget.ts)은 문서 ID와 현재 로그인 세션, UUID·제목·날짜를 검사한다. 별도 `mock` 문서는 모드를 비운 개발 빌드의 로컬 HTTP 연결에서만 위젯을 사용한다. [네이티브 모듈](../../../../mobile/ios/app/DdayWidgetBridge.swift)은 앱 전용 저장소에서 계정을 구분한다. 계정 변경·로그아웃·인증 만료 시 공유 파일을 삭제한다.
- [WidgetKit 확장](../../../../mobile/ios/DdayWidget/DdayWidget.swift)은 앱과 공유하는 파일의 `id`, `name`, `date`만 읽는다. 홈 화면 소형과 잠금 화면 직사각형·원형은 선택한 디데이 한 건을 공유한다. [날짜 모델](../../../../mobile/ios/DdayWidget/WidgetDday.swift)이 서울 기준 다음 일곱 번의 자정을 구하고 각 시점의 일수를 계산한다. 위젯은 `tring-dev:///ddays/{id}`로 상세를 연다. [나이테](../../../../mobile/ios/DdayWidget/DdayWidgetView.swift)의 두 곡선과 색상은 웹 원본과 함께 관리한다.

## 달력과 디데이

월간 달력의 오늘은 `Asia/Seoul` 기준으로 구한다. 월과 날짜는 연·월·일 값으로 다루며, 월 이동과 요일 계산에는 UTC 달력 연산을 사용한다. [달력 날짜 계산](../../../../web/src/calendar-date.ts)

[연·월 선택창](../../../../web/src/MonthPicker.tsx)은 연도와 월을 임시로 보관하고 확인할 때만 적용한다. 선택창이 열리면 웹이 `navigation-state.canGoBack`을 켜서 Android 뒤로 가기로 창만 닫는다. [스와이프](../../../../web/src/useMonthSwipe.ts) 중에는 옆 달의 날짜만 보여 주고 현재 선택일과 일정 조회 대상을 유지한다. 화살표와 선택창, 스와이프는 같은 월 이동 규칙을 사용한다. 취소하거나 같은 달을 고르면 선택일을 유지한다.

월간 일정은 연도와 월로 조회한다. 1900년 1월부터 2100년 12월까지 이동과 조회를 허용한다. 월을 바꾸면 이전 요청을 취소하고 해당 월의 1일을 선택한다. 달력 칸과 선택일 목록은 월간 응답을 일자별로 묶은 같은 데이터를 사용한다. `kind`는 일정 종류, `isHoliday`는 공휴일 여부를 나타낸다. 종류별 표시와 범례는 모양과 색을 함께 사용하며 날짜 버튼의 접근 가능한 이름에 종류별 개수가 포함된다. [월간 달력](../../../../web/src/MonthCalendar.tsx) · [선택일 일정](../../../../web/src/CalendarAgenda.tsx) · [백엔드 일정 모델](https://github.com/getagripclub/tring-backend/blob/main/src/main/kotlin/club/getagrip/dday/schedule/ScheduleModels.kt)

`/dday/new`는 달력에서 고른 날짜를 기준일로 사용한다. 날짜 차이는 서울 기준 오늘과 입력한 날짜를 비교해 달력 일수로 구한다. 앞뒤 공백을 제거한 제목은 1~100자이고 기준일은 `1900-01-01`부터 `2100-12-31`까지다. 이 연도 제한은 입력에만 적용해 범위 밖의 기존 기록도 조회할 수 있다. [폼](../../../../web/src/DdayForm.tsx) · [디데이 날짜 계산](../../../../web/src/dday.ts) · [백엔드 디데이 계약](https://github.com/getagripclub/tring-backend/blob/main/README.md#d-days)

기본 개발과 로그인한 앱 모드에서 등록은 `POST /ddays`, 수정은 `PUT /ddays/:id`에 `name`과 `date`를 함께 보낸다. 저장 중에는 재제출을 막는다. 앱에서 인증 실패가 확정된 요청만 갱신 후 한 번 다시 보낸다. 성공하면 상세와 해당 월의 캐시를 갱신한다. 다른 달로 옮기면 이전 달의 캐시에서 같은 ID를 제거하고 목록의 정렬 순서를 다시 조회한다. 폼을 벗어난 경우에는 캐시만 갱신한다. 기본 미리보기에서는 저장을 제공하지 않는다.

`/ddays/:id/edit`는 등록 폼에 기존 데이터를 채워 사용한다. 상세에서 수정 화면을 열면 방문 기록을 한 단계 추가하고, 취소와 저장 후에는 원래 상세로 복귀한다. 수정 중 상세 딥링크를 받으면 수정 화면을 닫고 요청받은 상세로 이동한다.

[삭제 확인창](../../../../web/src/DeleteDday.tsx)은 상세 화면에서 브라우저의 `dialog`를 열고 별도 방문 기록은 만들지 않는다. 확인 전 Android 뒤로 가기는 창만 닫는다. `DELETE /ddays/:id`가 성공하면 상세 캐시에서 항목을 제거하고 월간 일정과 목록을 갱신한다. 앱은 비어 있는 200과 204를 모두 삭제 성공으로 처리한다. 네트워크 오류와 5xx는 자동 재시도하지 않는다.

`/ddays`와 `/ddays/:id`는 미리보기와 같은 날짜 계산을 사용한다. 목록에서 입력 화면을 열면 서울 기준 오늘을 기준일로 넣는다. 기본 개발과 로그인한 앱 모드에서 달력과 목록은 공통 UUID로 상세를 연다. 기존 `/ddays/verification`과 `/ddays/calendar-review` 링크는 기본 개발 모드에서만 예시로 연결된다. 기본 미리보기에서는 빈 목록과 상세를 찾을 수 없다는 안내를 표시한다. [목록과 상세](../../../../web/src/DdayViews.tsx) · [개발용 예시](../../../../web/src/dday-examples.ts)

## 웹 아이콘과 이미지

[공통 스타일](../../../../web/src/styles.css)에 색상, 글자 크기, 여백과 버튼 역할을 정의한다. [로그인](../../../../web/src/login.css)도 같은 변수를 쓰며 공식 로그인 버튼에는 제공자 색을 유지한다. 달력 선택일과 상세의 나이테는 항상 두 겹이다. 큰 글자나 긴 일수는 나이테와 숫자를 분리해 보여 준다.

- [공통 아이콘](../../../../web/src/components/icons/index.ts)에서 사용하는 Lucide 아이콘만 이름으로 내보낸다. 트링 전용 아이콘은 [icons](../../../../web/src/assets/icons)에 `kebab-case.svg`로 두고 `?react`를 붙여 PascalCase 이름으로 내보낸다. 단색은 `currentColor`, 기본 크기는 24px, 선 두께는 2로 맞춘다. 작은 아이콘에는 16·20px, 큰 아이콘에는 32px을 사용한다.
- 텍스트와 함께 표시하는 아이콘에 `aria-hidden="true"`를 지정한다. 아이콘만 있는 버튼은 버튼에 `aria-label`을 지정한다.
- [일러스트](../../../../web/src/assets/illustrations)는 로그인 그림처럼 일반 URL로 가져와 `<img>`로 표시한다. [디데이 나이테](../../../../web/src/assets/illustrations/tree-rings.svg)처럼 CSS 색을 상속할 때는 `?react`로 가져온다. 장식 이미지의 `alt`는 비운다.
- 일반 이미지는 `web/src/assets/images/`에 WebP를 우선 사용한다. 소셜 로그인 로고는 [공식 원본과 출처](../../../../web/src/assets/brands/SOURCES.md)를 함께 유지한다. 고정 주소가 필요한 [파비콘](../../../../web/public/favicon.svg)은 `web/public/`에 둔다.

```tsx
import { ChevronLeft, DdayIcon } from './components/icons';

<>
  <button type="button" aria-label="이전 달">
    <ChevronLeft aria-hidden="true" />
  </button>
  <span><DdayIcon width={20} height={20} aria-hidden="true" />디데이</span>
</>
```

## 앱 아이콘과 시작 화면

앱 아이콘과 시작 화면은 [모바일 원본과 사용처](../../../../mobile/assets/README.md)를 기준으로 관리한다. [Expo 설정](../../../../mobile/app.json)과 저장소에서 관리하는 iOS·Android 리소스를 함께 갱신한다. 변경 사항은 네이티브 앱 빌드에 포함한다.

## 앱 로그인

[모드와 제공자 설정](../../../../README.md#앱-로그인)을 갖춘 앱에서만 로그인한다. 앱 모드의 웹은 v1 `web-ready`에 `mode: 'app'`과 문서별 `documentId`를 보낸다. 앱은 `app-ready`의 `auth`·`api` 기능과 `auth-state`를 전달한다. 웹은 `sign-in` 메시지에 제공자 이름 하나만 담아 보낸다. [브리지](../../../../mobile/src/bridge.ts)는 등록된 웹 출처의 최상위 화면과 문서 ID가 모두 일치할 때만 계정 정보와 데이터를 전달한다.

[네이티브 SDK](../../../../mobile/src/native-auth.ts)가 Google·Apple에서 ID 토큰을, 카카오·네이버에서 액세스 토큰을 받는다. [인증 처리](../../../../mobile/src/auth.ts)는 지정한 HTTPS API로 토큰을 교환하고 SecureStore에 리프레시 토큰을 저장한 뒤 `GET /users/me`로 같은 계정인지 확인한다. 웹에 전달하는 사용자 필드는 `id`, `email`, `nickname`, `createdAt`으로 한정한다. SDK·서버의 오류 원문과 토큰을 브리지로 보내지 않는다.

앱은 첫 연결에서 저장된 리프레시 토큰을 교체해 세션을 복원한다. 로그인·복원마다 새 `sessionId`를 발급하고 같은 세션 안에서는 토큰이 바뀌어도 유지한다. 동시 갱신은 하나의 요청을 공유한다. 이전 토큰으로 보낸 요청의 401이 늦게 도착하면 현재 토큰으로 한 번만 다시 보낸다. 갱신 도중 로그아웃하면 웹에 먼저 계정 해제를 알리고 갱신이 끝난 뒤 최신 토큰을 폐기한다.

[앱 API 요청](../../../../mobile/src/api.ts)은 월별 일정과 디데이 목록·상세·등록·수정·삭제에 한정한다. 앱이 요청의 경로, 메서드, 본문을 검사하고 인증 헤더를 만든다. 성공 데이터는 응답 모델의 필드만 복사한다. 오류는 상태 코드만 전달하고 네트워크 오류는 0으로 표시한다. [웹의 API 연결](../../../../web/src/native-api.ts)은 세션별로 대기 요청과 QueryClient를 관리한다. 세션이 끝나면 이전 캐시와 요청을 정리하고 기존 계정의 조회·수정 화면으로 돌아가지 않도록 방문 기록을 확인한다.

## 웹 API

기본 개발 모드에서 [Vite 개발 서버](../../../../web/vite.config.ts)가 로컬 임시 포트에 MSW 서버를 띄우고 같은 출처의 `/api` 요청을 전달한다. [조회 핸들러](../../../../web/mocks/handlers.ts)는 개발 서버마다 예시 데이터를 새로 만들고 서울 날짜를 기준으로 `days`를 계산한다. 앱을 다시 열면 같은 서버를 사용한다. 미등록 요청은 MSW에서 404로 끝난다.

[공통 요청](../../../../web/src/api.ts)은 기본 개발 모드에서 `fetch`를, 앱 모드에서는 로그인한 세션의 브리지를 사용한다. [App](../../../../web/src/App.tsx)이 TanStack Query의 QueryClient를 제공한다. 목록은 `useInfiniteQuery`로 0페이지부터 20건씩 읽고, `hasNext`가 참일 때만 다음 페이지를 요청한다. 페이지에 걸쳐 중복된 UUID는 한 번만 표시한다. 상세는 목록과 독립적으로 UUID를 키로 조회한다. 기본 미리보기에서는 월간 일정, 목록, 상세 API를 호출하지 않는다.

[화면 이동](../../../../web/src/App.tsx)은 상세에 진입하기 전 방문 기록에 링크 주소와 스크롤 위치를 저장한다. 복귀 시 이전 화면의 링크에 초점을 돌려주고 스크롤을 복원한다. 상세 이동은 API 응답과 애니메이션 완료를 기다리지 않고 브리지에 경로를 응답한다. 시스템의 동작 줄이기가 켜지면 좌우 전환과 버튼의 크기 변화를 생략한다.
