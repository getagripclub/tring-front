# 트링 앱 아이콘과 시작 화면

| 사용처 | 파일 | 반영 방법 |
| --- | --- | --- |
| iOS · App Store | [icon.png](icon.png) · 1024×1024 RGB | [Xcode AppIcon](../ios/app/Images.xcassets/AppIcon.appiconset)에 같은 파일을 넣고 [빌드에 포함해 제출](https://developer.apple.com/help/app-store-connect/manage-app-information/add-an-app-icon/)한다. |
| Google Play | [google-play.png](google-play.png) · 512×512 RGBA | [Play 스토어 등록정보](https://developer.android.com/distribute/google-play/resources/icon-design-specifications)에 사용한다. |
| Android 홈 화면 | [컬러 전경](adaptive-icon.png) · [테마용 단색](monochrome-icon.png) | [Expo 설정](../app.json)과 [네이티브 런처](../android/app/src/main/res/mipmap-anydpi-v26)에 연결한다. Android 7용 일반·원형 WebP도 함께 관리한다. |
| 앱 시작 화면 | [splash-icon.png](splash-icon.png) | [iOS 시작 화면](../ios/app/SplashScreen.storyboard)과 [Android 시작 테마](../android/app/src/main/res/values/styles.xml)에서 사용한다. Android 12 이상은 시스템 시작 화면에 런처 아이콘을 사용한다. |
| Android 알림 | [notification-icon.png](notification-icon.png) · 96×96 | 흰색 심벌과 투명 배경이다. 푸시 알림 연동은 별도 작업이다. |

## 원본 교체

1. 컬러 원본은 [splash-icon.png](splash-icon.png)에 투명 배경의 정사각형 PNG로 준비한다. 한 변은 최소 1024px이다. 단색 원본은 [notification-icon.svg](notification-icon.svg)에서 관리한다.
2. macOS에서 Xcode와 `cwebp`가 준비되면 저장소 루트에서 아래 명령을 실행한다. `cwebp`는 Homebrew의 `webp` 패키지에 포함된다. 기존 산출물을 사용하는 일반 앱 빌드에는 이 명령이 필요 없다.

```sh
pnpm --filter tring-mobile icons:export
node --test mobile/tests/icons.test.mjs
```

3. [내보내기 스크립트](../scripts/export-icons.swift)가 갱신한 이 폴더와 `ios/`, `android/`의 이미지 파일을 함께 커밋한다. 배경색을 바꾸면 스크립트와 Expo 설정, iOS 시작 화면, [Android 색상](../android/app/src/main/res/values/colors.xml)의 `#7654B3`도 함께 갱신한다.
4. 앱을 다시 빌드해 홈 화면과 처음 실행할 때의 로고를 확인한다. 스토어용 파일은 모서리를 둥글게 자르지 않는다. Android 전경은 [108dp 중 가운데 66dp](https://developer.android.com/develop/ui/compose/system/icon_design_adaptive)에 주요 모양이 들어가도록 여백을 확인한다.
