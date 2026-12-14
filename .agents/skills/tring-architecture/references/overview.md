# TRING 구조

## 현재 구성

`tring-web`과 `tring-mobile`은 한 pnpm 워크스페이스와 루트 lockfile을 공유한다. 패키지별 명령은 해당 앱의 `package.json`에서 확인한다. [워크스페이스 설정](../../../../pnpm-workspace.yaml) · [개발 환경](../../../../README.md)

| 영역      | 진입점과 현재 상태                                                                                                                                                                                         |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `web/`    | React·TypeScript·Vite 웹 앱이다. `main.tsx`가 웹 스타일과 폰트를 연결하고, `App.tsx`가 월간 달력 홈과 디데이 목록, 상세, 입력 및 미리보기를 표시한다. [웹 진입점](../../../../web/src/main.tsx) · [App](../../../../web/src/App.tsx) |
| `mobile/` | iOS·Android용 Expo·React Native 앱이다. Expo Router의 `/` 진입점인 `index.tsx`가 설정한 웹 주소를 WebView로 연다. [앱 패키지](../../../../mobile/package.json) · [앱 진입점](../../../../mobile/src/app/index.tsx) |

## 계획된 웹·앱 경계

- **웹**은 달력·디데이·일정 화면과 화면 안 이동을 담당한다. Vite의 정적 산출물을 앱과 독립적으로 배포하고, 같은 HTTPS 주소에서 웹 버전을 교체한다.
- **설치 앱**은 `react-native-webview`로 설정된 HTTPS 주소를 열고, 첫 연결에 실패하면 다시 시도할 수 있다. 개발 빌드는 `localhost`와 `127.0.0.1`의 HTTP 연결도 허용한다. 네이티브 로그인 창, 푸시, 위젯은 후속 단계에서 연결한다.
- 웹뷰 브리지는 설정한 웹 출처에서 받은 준비 메시지의 버전을 확인하고 지원 기능을 응답한다. 앱이 웹에 디데이 상세 경로를 전달하면, 웹이 경로 반영을 응답할 때까지 앱의 딥링크를 대기 상태로 둔다. Android 시스템 뒤로 가기는 디데이 목록, 상세, 입력 화면에서 방문 기록상 바로 앞의 화면으로 이동한다. 상세를 URL로 직접 열면 디데이 목록을 돌아갈 화면으로 사용한다. 달력 홈에서 받은 딥링크는 상세에서 달력으로 돌아간다.

월간 달력의 오늘은 `Asia/Seoul` 기준으로 구한다. 월과 날짜는 연·월·일 값으로 다루며, 월 이동과 요일 계산에는 UTC 달력 연산을 사용한다. [달력 날짜 계산](../../../../web/src/calendar-date.ts)

달력 날짜 칸의 일정 표시와 선택일 목록은 같은 날짜의 항목을 사용한다. 디데이 목록과 달력은 개발용 디데이 예시를 공유하고 같은 상세 주소로 연결한다. 공휴일 예시는 개발 모드에서 표시하며, 백엔드 계약의 `kind`는 일정 종류, `isHoliday`는 공휴일 여부를 나타낸다. 일정 API 연결은 후속 단계다. [월간 달력](../../../../web/src/MonthCalendar.tsx) · [선택일 일정](../../../../web/src/CalendarAgenda.tsx) · [백엔드 일정 모델](https://github.com/getagripclub/tring-backend/blob/main/src/main/kotlin/club/getagrip/dday/schedule/ScheduleModels.kt)

`/dday/new`는 달력에서 고른 날짜를 기준일로 받아 입력과 미리보기를 제공한다. 날짜 차이는 서울 기준 오늘과 입력한 날짜를 비교해 달력 일수로 구한다. 양끝 공백을 제거한 제목의 100자 제한과 `YYYY-MM-DD` 기준일은 백엔드의 디데이 입력 계약에 맞춘다. 폼 값은 화면의 미리보기에만 사용한다. [폼](../../../../web/src/DdayForm.tsx) · [디데이 날짜 계산](../../../../web/src/dday.ts) · [백엔드 디데이 계약](https://github.com/getagripclub/tring-backend/blob/main/README.md#d-days)

`/ddays`와 `/ddays/:id`는 미리보기와 같은 날짜 계산을 사용한다. 목록에서 입력 화면을 열면 서울 기준 오늘을 기준일로 넣는다. 개발 모드의 달력과 목록은 공통 UUID로 상세를 연다. 기존 `/ddays/verification`과 `/ddays/calendar-review` 링크도 개발 모드에서 같은 예시로 연결된다. 배포용 빌드에서는 빈 목록과 상세를 찾을 수 없다는 안내를 표시한다. [목록과 상세](../../../../web/src/DdayViews.tsx) · [개발용 예시](../../../../web/src/dday-examples.ts)

## 웹 API

[Vite 개발 서버](../../../../web/vite.config.ts)가 로컬 임시 포트에 MSW 서버를 띄우고 같은 출처의 `/api` 요청을 전달한다. [조회 핸들러](../../../../web/mocks/handlers.ts)는 개발 서버마다 예시 데이터를 새로 만들고 서울 날짜를 기준으로 `days`를 계산한다. 앱을 다시 열면 같은 서버를 사용한다. 미등록 요청은 MSW에서 404로 끝난다.

[공통 요청](../../../../web/src/api.ts)은 `fetch`로 조회하고, TanStack Query의 키를 연·월, 페이지·크기, 상세 UUID로 구분한다. [웹 진입점](../../../../web/src/main.tsx)이 QueryClient를 제공한다. 목록·상세와 달력 화면의 API 연결은 후속 단계다.
