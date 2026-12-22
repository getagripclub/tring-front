# 모바일 스토어 배포

`main` push에서 원격 PR 병합 정보와 첫 부모를 대조한 뒤에만 이전/현재 빌드 번호를 비교한다. 현재 저장소의 squash 병합을 지원한다. 일반 PR CI, 닫기만 한 PR, 직접 push, 여러 커밋이 한꺼번에 들어오는 push, force-push에는 업로드하지 않는다.

- iOS: `mobile/app.json`의 `expo.ios.buildNumber`와 Xcode Release 앱·위젯의 `CURRENT_PROJECT_VERSION`를 함께 올린다. 실제 앱 `CFBundleVersion`은 이 Xcode 값에서 해석된다.
- Android: `mobile/app.json`의 `expo.android.versionCode`만 올린다. Gradle이 이 값을 읽는다.
- 번호가 그대로면 해당 플랫폼 작업 미실행. 내려가거나 앱/위젯 iOS 번호가 안 맞으면 배포 판단 실패. 표시 버전만 바뀌어도 배포하지 않는다.
- 앱 설정 또는 웹 배포만 바뀌어도 번호가 그대로라면 스토어에 업로드하지 않는다.

iOS는 `ios-testflight.yml`, Android는 `android-play.yml`, 웹은 기존 `frontend-pages.yml`에서 실행한다. 세 워크플로가 같은 병합 SHA를 독립적으로 검증하며, 어느 쪽도 나머지 플랫폼을 기다리지 않는다. 웹은 모바일 빌드 번호와 무관하며 기존 Pages 배포 조건과 키를 유지한다.

같은 플랫폼의 배포 작업은 한 번에 하나만 실행한다. 진행 중인 배포는 취소하지 않고, 새 배포가 들어오면 해당 플랫폼의 이전 대기 작업만 교체해 마지막 대기 작업 한 건을 남긴다. 플랫폼 간에는 대기열을 공유하지 않는다.

## GitHub 설정

1. `testflight`, `play-internal` Environment를 만들고 Deployment branches를 `main`으로 제한한다. 워크플로 파일 변경을 리뷰하고 `main` 직접 push를 막는다.
2. iOS 환경 Variables: `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_TEAM_ID`. Secrets: `ASC_KEY_P8`(파일 원문), `IOS_CERT_P12_B64`, `IOS_CERT_PASSWORD`, `IOS_APP_PROFILE_B64`, `IOS_WIDGET_PROFILE_B64`. Base64는 암호화가 아니므로 Secrets에만 넣는다. 두 프로파일은 메인 앱/위젯 각각의 App Store 배포용이며 앱 그룹과 해당 capability를 반영해야 한다. 업로드는 App Store Connect까지이며 외부 TestFlight 그룹 배정이나 App Store 공개는 별도다.
3. Android 환경 Variables: `TRING_ANDROID_KEY_ALIAS`, `PLAY_WIF_PROVIDER`, `PLAY_SERVICE_ACCOUNT`. Secrets: `TRING_ANDROID_KEYSTORE_B64`, `TRING_ANDROID_KEYSTORE_PASSWORD`, `TRING_ANDROID_KEY_PASSWORD`. Google 신뢰 조건을 저장소와 `play-internal` 환경 및 `main`으로 제한하고 서비스 계정에 트링 테스트 트랙 배포 권한을 준다. 최종 패키지 등록과 Play Console의 첫 업로드는 선행한다. 프로덕션 트랙에는 쓰지 않는다.
4. 두 환경의 Variables에 HTTPS `EXPO_PUBLIC_WEB_URL`·`EXPO_PUBLIC_API_URL`과 사용할 로그인 공개 설정을 넣는다. 스토어와 서명용 키를 `EXPO_PUBLIC_*`에 넣지 않는다. 이 워크플로는 출시 빌드에서 지원하는 로그인 하나 이상을 요구한다.
5. 준비한 플랫폼만 **저장소 Variables**의 `TRING_ENABLE_IOS_UPLOAD` 또는 `TRING_ENABLE_ANDROID_UPLOAD`를 `true`로 설정한다. 기본은 둘 다 비활성이다. 설정만 켜도 기존 버전이 재배포되진 않는다. 다음 번호 증가 PR부터 시작한다.

검증: `node --test deploy/mobile/release-versions.test.mjs`, `python3 deploy/mobile/test_upload_play.py`. 실제 서명·업로드는 해당 환경이 준비된 뒤 첫 번호 증가 PR에서 확인한다.

### Discord 배포 알림
`mobile-deploy-notifications` GitHub 환경을 `main` 전용으로 만들고 환경 Secret
`TRING_MOBILE_DEPLOY_DISCORD_WEBHOOK_URL`에 Discord 웹훅 URL을 저장한다. 기존
웹훅으로 스레드에 보내려면 URL 끝에 `?thread_id=<스레드 ID>`를 붙인다.
알림은 기본 브랜치에 알림 워크플로가 반영된 이후에 완료된 두 모바일 배포
워크플로만 확인하며, 실제 업로드 성공·실패와 배포 취소를 구분한다.
버전 변경 없음 또는 업로드 비활성화로 배포 잡이 건너뛴 경우 알림을 보내지 않는다.
알림의 업로드 성공은 스토어 처리 완료나 테스터 설치를 뜻하지 않는다.
