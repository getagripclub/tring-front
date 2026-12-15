# 트링 앱 아이콘과 시작 화면

트링의 나이테는 모든 크기에서 두 겹이다. 화면의 디데이 값과 관계없이 모양을 유지한다. [두 겹 SVG](notification-icon.svg)의 투명도에서 모든 모바일 이미지를 만든다.

| 앱 아이콘 | Android 알림 미리보기 |
| --- | --- |
| <img src="icon.png" width="112" alt="청록 배경과 연두색 나이테" /> | <img src="notification-preview.png" width="112" alt="청록 배경에 표시한 흰색 알림용 나이테" /> |

알림용 [notification-icon.png](notification-icon.png)는 **투명한 바탕에 흰색**이라 흰 화면에서는 잘 보이지 않는다. 배경을 넣은 `notification-preview.png`는 문서 전용이다. 실제 푸시 연결은 별도 작업이다.

| 사용처 | 파일 | 반영 방법 |
| --- | --- | --- |
| iOS · App Store | [icon.png](icon.png) · 1024×1024 RGB | [Xcode AppIcon](../ios/app/Images.xcassets/AppIcon.appiconset)에 같은 파일을 넣고 [빌드에 포함해 제출](https://developer.apple.com/help/app-store-connect/manage-app-information/add-an-app-icon/)한다. |
| Google Play | [google-play.png](google-play.png) · 512×512 RGBA | [Play 스토어 등록정보](https://developer.android.com/distribute/google-play/resources/icon-design-specifications)에 사용한다. |
| Android 홈 화면 | [컬러 전경](adaptive-icon.png) · [테마용 단색](monochrome-icon.png) | [Expo 설정](../app.json)과 [네이티브 런처](../android/app/src/main/res/mipmap-anydpi-v26)에 연결한다. Android 7용 일반·원형 WebP도 함께 관리한다. |
| 앱 시작 화면 | [splash-icon.png](splash-icon.png) | [iOS 시작 화면](../ios/app/SplashScreen.storyboard)과 [Android 시작 테마](../android/app/src/main/res/values/styles.xml)에서 사용한다. Android 12 이상은 시스템 시작 화면에 런처 아이콘을 사용한다. |

## 원본 교체

1. [notification-icon.svg](notification-icon.svg)는 1024px 이상의 정사각형, 투명 배경, 흰색 두 선으로 준비한다. 웹 심벌과 바깥·안쪽 곡선을 맞춘다.
2. macOS에서 Xcode와 `cwebp`가 준비되면 저장소 루트에서 아래 명령을 실행한다. `cwebp`는 Homebrew의 `webp` 패키지에 포함된다. 기존 산출물을 사용하는 일반 앱 빌드에는 이 명령이 필요 없다.

```sh
pnpm --filter tring-mobile icons:export
node --test mobile/tests/icons.test.mjs
```

3. [내보내기 스크립트](../scripts/export-icons.swift)가 갱신한 이 폴더와 `ios/`, `android/`의 파일을 함께 반영한다. 대표색 `#005D52`를 바꾸면 스크립트, Expo, iOS 시작 화면, [Android 색상](../android/app/src/main/res/values/colors.xml), [연결 오류 화면](../src/app/index.tsx)과 웹을 함께 확인한다.
4. 앱을 다시 빌드해 홈 화면과 처음 실행할 때의 로고를 확인한다. 스토어용 파일은 모서리를 둥글게 자르지 않는다. Android 전경은 [108dp 중 가운데 66dp](https://developer.android.com/develop/ui/compose/system/icon_design_adaptive)에 주요 모양이 들어가도록 여백을 확인한다.
