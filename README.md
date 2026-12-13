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

### 웹 배포 검증

GitHub Actions의 **Web verification builds**에서 같은 커밋의 A·B 배포 파일을 내려받을 수 있습니다. 로컬에서 만들 때는 `VITE_WEB_RELEASE=A pnpm --filter tring-web build` 또는 `VITE_WEB_RELEASE=B pnpm --filter tring-web build`를 실행합니다. 각 빌드는 `web/dist/`를 새로 생성하므로 다음 빌드 전에 이전 결과를 따로 보관합니다.

검증용 HTTPS 주소의 루트에 A를 먼저 배포한 뒤 같은 주소에 B를 배포합니다. 이전 버전은 호스팅 서비스의 배포 이력에 보관하고, 롤백할 때 A를 다시 활성화합니다. `index.html`은 재검증하도록 설정하고, 새 배포의 진입 문서를 공개하기 전에 정적 파일을 업로드합니다. 전환 중 기존 화면이 참조하는 이전 해시 파일도 계속 제공해야 합니다.

## 모바일 개발

iOS는 Xcode와 CocoaPods, Android는 JDK 21과 Android SDK가 필요합니다. 사용할 플랫폼의 명령으로 개발 빌드를 설치합니다.

```sh
pnpm --filter tring-mobile ios
pnpm --filter tring-mobile android
```

개발 빌드가 설치된 기기에서는 `pnpm --filter tring-mobile start`로 Metro를 실행합니다. 개발용 앱 식별자는 `com.example.tring`, URL 스킴은 `tring-dev`입니다.

고정 HTTPS 주소를 웹뷰에 연결하는 작업은 [단계별 구현 계획](https://chatgpt.com/space/page_caf7373c87308191a9cf47aa03f8b27f)에 포함되어 있습니다.
