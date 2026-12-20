# 트링 웹 배포: Cloudflare Pages 무료 플랜

GitHub Actions는 PR에서는 검사만 하고, `main`에서만 정적 앱 번들을 `tring-web-preview.pages.dev`로 배포합니다. 앱이나 API·DB는 이 작업으로 배포되지 않습니다. Pages Functions, Workers, R2는 사용하지 않습니다. 이미 만들어둔 Direct Upload 프로젝트의 **production branch가 main인지** 첫 배포 전에 확인하세요.

## 무료 한도와 첫 배포

- `getagripclub` 조직의 GitHub Actions 초과 사용 차단 예산을 먼저 확인합니다. 무료 한도 소진 시 유료 사용을 허용하지 않습니다. [GitHub 예산 문서](https://docs.github.com/en/billing/how-tos/set-up-budgets)
- CI는 Pages 무료 플랜의 파일 개수·파일당 용량을 검사합니다. 한도 전에 경고하며, 초과하면 업로드 전에 실패합니다. [Pages 한도](https://developers.cloudflare.com/pages/platform/limits/)
- GitHub Actions 설정에서 **Only notify for failed workflows**를 켜면 자신이 시작한 워크플로의 실패 알림을 받을 수 있습니다. [알림 문서](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs)
- 배포할 파일은 공개됩니다. `noindex`는 검색 노출을 줄일 뿐 인증이나 접근 제한이 아닙니다. 개인 데이터, OAuth 비밀키 또는 환경 파일을 정적 번들에 넣지 않습니다.

| 유형 | 이름 | 값 |
| --- | --- | --- |
| Variable | `TRING_PAGES_ACCOUNT_ID` | 프로젝트가 있는 Cloudflare 계정 ID |
| Secret | `TRING_PAGES_API_TOKEN` | 전용 API 토큰: 해당 Cloudflare 계정의 **Cloudflare Pages: Edit**만 허용. |
| Variable | `TRING_PAGES_DEPLOY_ENABLED` | 확인 전에는 미등록(꺼짐). 준비 완료 후 승인받아 `true` 설정. |

Pages Edit는 계정 범위라 **동일 계정에 다른 Pages 프로젝트가 있다면 그 프로젝트에도 적용**됩니다. 배포 스크립트는 트링 프로젝트만 대상으로 고정하지만 토큰 자체의 범위를 줄이지는 않습니다. 프로젝트 단위로 분리해야 하면 트링 전용 Cloudflare 계정을 쓰거나 토큰을 저장하지 않고 Cloudflare 대시보드에서 수동 업로드합니다. [Direct Upload 자동화 안내](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)

## 현재 main 다시 빌드하기

GitHub Actions에서 **Tring frontend Pages → Run workflow**를 선택하고 브랜치를 `main`으로 지정합니다. 검증을 통과하면 `tring-pages-<SHA>` 산출물을 하루 동안 내려받을 수 있습니다. `TRING_PAGES_DEPLOY_ENABLED=true`이면 같은 실행에서 Cloudflare Pages에도 게시합니다.

대시보드에서 직접 배포하려면 산출물의 `version.json`에 적힌 SHA가 현재 `main`의 SHA와 일치하는지 확인합니다. ZIP을 풀어 `index.html`, `version.json`, `_headers`, `assets/`가 바로 들어 있는 폴더를 기존 `tring-web-preview` 프로젝트의 **Production**에 업로드합니다.

## 배포 결과 검증

업로드 후 Actions에서 공개 `/version.json`의 SHA, `/`와 `/ddays`, 두 경로가 불러오는 JavaScript를 확인합니다. HTML과 버전 정보는 캐시하지 않고, 파일 이름에 해시가 붙은 자원만 장기 캐시합니다. 다시 열면 새 번들을 받고, 열린 화면을 강제로 새로고침하지 않습니다. 되돌릴 때는 Pages 롤백 기능을 사용합니다.

`mobile/.env.local`에서 `EXPO_PUBLIC_WEB_URL=https://tring-web-preview.pages.dev/`를 쓸 수 있으나, 로그인과 계정 데이터에는 OCI 백엔드의 별도 HTTPS `EXPO_PUBLIC_API_URL`이 필요합니다.
