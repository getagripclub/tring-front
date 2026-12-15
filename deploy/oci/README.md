# OCI 프론트 배포

`main`에 병합하면 GitHub Actions가 모바일·웹 검사를 실행하고, 검사를 통과한 커밋의 앱 모드 웹 번들만 OCI로 보냅니다. PR에서는 검사와 빌드만 실행합니다. OCI의 Nginx가 정적 파일을 직접 제공합니다. Pages와 Workers는 사용하지 않습니다. Cloudflare를 쓰는 경우 아래 HTTPS 호스트 앞에서 CDN으로만 사용할 수 있습니다.

## 첫 병합 전에 한 번만

1. OCI에 sudo나 Docker 권한이 없는 **전용 사용자** `tring-web-deploy`를 만들고, 이 사용자만 쓸 수 있고 Nginx는 읽을 수 있는 `/srv/tring-web` 디렉터리(권장 755)를 만듭니다. 서버에 [수신 스크립트](receive.py)를 root 소유의 `/usr/local/libexec/tring-web-receive`(755)로 설치합니다. 배포 사용자는 이 스크립트나 Nginx 설정을 수정할 수 없어야 합니다.
2. GitHub에 넣을 SSH 키는 이 배포 전용으로 쓰세요. 기존 Windows 키가 이 용도로만 제한되어 있다면 재사용할 수 있지만, 개인 로그인·운영 관리자 키는 등록하지 않습니다. 전용 사용자의 `authorized_keys`에 **공개키만** 다음 형식으로 등록합니다. 배포 사용자의 홈과 `.ssh`는 관리자만 수정할 수 있도록 하세요.

   ```text
   restrict,command="/usr/local/libexec/tring-web-receive" ssh-ed25519 <배포_공개키> tring-web-ci
   ```

   서버에서 `tring-web-deploy`를 이미 운영 중인 다른 계정의 그룹에 넣지 마세요. SSH 키는 파일 전송 외 임의 명령이나 포트 포워딩에 사용할 수 없습니다.
3. **트링 프론트 전용 HTTPS 호스트**의 Nginx `server { ... }` 안에 [OCI 위치 설정](nginx.locations.conf)을 포함합니다. 루트 경로를 쓰는 앱이라 기존 서비스 호스트의 공용 `/tring/` 경로에 그대로 넣지 않습니다. 컨테이너 Nginx라면 디렉터리 전체를 `/srv/tring-web:/srv/tring-web:ro`로 마운트해야 링크가 바뀌어도 같은 마운트에서 따라갑니다. 설정 추가 전후 `nginx -t`를 확인하세요. 기존 API의 `/dday`·DB·다른 서비스는 변경하지 않습니다.
4. 저장소 **Settings → Secrets and variables → Actions**에 아래 값을 등록합니다.

   | 유형 | 이름 | 값 |
   | --- | --- | --- |
   | Secret | `TRING_OCI_DEPLOY_KEY` | Windows의 배포 전용 **개인키 파일 전체**(비밀번호 없는 CI 전용 키). 저장소·챗·로그에는 넣지 않습니다. |
   | Secret | `TRING_OCI_KNOWN_HOSTS` | 접속할 호스트의 검증된 SSH 호스트 공개키 한 줄: `<TRING_OCI_HOST> ssh-ed25519 <서버_호스트_공개키>`. 기존 신뢰할 수 있는 관리자 접속에서 서버 키 지문을 대조합니다. |
   | Variable | `TRING_OCI_HOST` | GitHub runner가 접속할 OCI 호스트명 또는 IPv4. SSH 포트 22. |
   | Variable | `TRING_WEB_URL` | 공개 프론트 HTTPS 원점. 예: `https://tring-web.example.com`. 경로나 API 주소가 아닙니다. |

Windows에서 파일 내용을 화면에 출력하지 않고 등록하려면 CMD에서 다음처럼 실행합니다.

```bat
gh secret set TRING_OCI_DEPLOY_KEY --repo getagripclub/tring-front < "%USERPROFILE%\.ssh\tring-oci-deploy"
```

## 배포와 확인

배포는 `releases/<commit SHA>/`에 별도 버전으로 저장하고, 파일 검사 통과 후 `current` 링크를 원자적으로 바꿉니다. `/`와 `/ddays`는 새 HTML을 읽고, 버전이 있는 파일을 캐시합니다. 기존 탭이 사용 중인 이전 자원도 유지합니다. 동일 SHA는 동일한 빌드만 재시도할 수 있습니다.

Actions는 공개 HTTPS에서 `/version.json`, `/`, `/ddays`와 실제 JavaScript가 새 커밋을 제공하는지 확인합니다. 전환 뒤 공개 검증이 실패하면 워크플로가 실패로 표시되며 자동 롤백하지 않습니다. 필요 시 운영자가 이전 릴리스 디렉터리가 있는지 확인하고, 같은 파일시스템에서 새 상대 심볼릭 링크를 만든 뒤 `mv -Tf`로 `current`를 전환합니다. 검증 실패나 전송 오류로 아직 전환되지 않았다면 기존 링크가 유지됩니다. OCI 디스크를 보호하기 위해 릴리스가 20개에 도달하면 새 배포를 중단합니다. 오래된 탭과 롤백 기간을 고려해 **현재 버전을 빼고** 오래된 릴리스를 정리합니다.

앱의 `EXPO_PUBLIC_WEB_URL`에는 이 HTTPS 프론트 주소를 넣습니다. `EXPO_PUBLIC_API_URL`은 별도의 **HTTPS 백엔드 API** 주소입니다. OCI에 정적 프론트를 올리는 것만으로 API의 HTTPS나 모바일 OAuth가 활성화되지는 않습니다. 브라우저에서는 기존 앱 모드의 로그인 안내가 보입니다.
