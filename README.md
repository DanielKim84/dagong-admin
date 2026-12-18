# dagong-admin

다공 공통 관리자입니다. 맛다공과 여다공(준비 중)을 한 화면에서 위쪽 탭으로 바꿔 가며 관리합니다.

| 부분 | 주소 | 하는 일 |
| --- | --- | --- |
| 관리자 화면 (`frontend`, React + Vite) | http://localhost:5842 | 공통 로그인으로 들어와 사진·맛객 신고·이의 신청·태그 요청·가게 제보를 처리하고, 태그 관리·운영 설정을 고칩니다(사용자 현황·사용자 관리 포함, 포인트는 준비 중). |
| 관리자 서버 (`backend`, Spring Boot) | http://localhost:4842 | 관리자 토큰인지 확인하고, 화면 요청을 각 서비스 서버의 관리자 API로 전달합니다. DB는 쓰지 않습니다. |

## 로그인과 권한

- 공통 로그인(`dagong-auth`, 4840)에 등록된 관리자 화면 client `dagong-admin-web`으로 로그인합니다(Authorization Code + PKCE).
  맛다공 앱의 한 기기 로그인 규칙은 관리자 화면에 걸리지 않습니다.
- 관리자 API는 `roles` 클레임에 `ADMIN`이 있는 토큰만 받습니다. 권한은 공통 계정 DB `account_roles`에 넣습니다.
  권한이 없는 계정으로 들어오면 화면이 "관리자 권한이 없는 계정이에요"를 보여 줍니다.
- 관리자 서버와 맛다공 서버는 요청마다 공통 로그인 서버의 `/api/v1/admin/session`으로 아직 로그인 중인지 확인합니다
  (답은 30초 기억). 관리자 서버는 인증 서버에 닿지 못하면 요청을 막습니다.

## 요청 흐름

```
관리자 화면(5842) ──/api/v1/...──▶ 관리자 서버(4842) ──/api/v1/admin/...──▶ 맛다공 서버(4845)
                 └─/media/...──────────────────────────────────────────────▶ 맛다공 서버(사진)
```

- `/api/v1/me`, `/api/v1/services`: 관리자 이름(공통 로그인 서버에서 읽음)과 위쪽 서비스 탭.
- `/api/v1/accounts/names?ids=`: "처리 끝" 목록에 보일 처리한 관리자 이름(공통 로그인 서버에 그대로 물음).
- `/api/v1/accounts?ids=`, `/api/v1/accounts/search?email=`, `/api/v1/accounts/{id}/actions`, `PUT`·`DELETE /api/v1/accounts/{id}/admin`:
  사용자 관리의 로그인 방법·이메일(가림)·막힌 범위, 이메일로 찾기, 관리자 권한 주기·빼기(공통 로그인 서버에 그대로 물음).
- `POST /api/v1/users/{id}/block`·`/unblock`: 공통 로그인 서버에서 로그인을 먼저 막고(풀고), 이어서 맛다공 서버에서 그 맛객을
  다른 사람에게 가립니다(`AdminUserController`). 두 번째가 실패하면 다시 누르면 됩니다.
- `/api/v1/matdagong/**`: 맛다공 서버 `/api/v1/admin/**`로 그대로 전달합니다. 맛다공 서버도 관리자 토큰·ADMIN을 다시 확인하고,
  누가 언제 무엇을 처리했는지는 처리한 일과 함께 맛다공 DB에 남깁니다.

## 실행

```powershell
.\gradlew.bat :backend:bootRun                 # 관리자 서버 4842 (JAVA_HOME은 JDK 21)
npm.cmd --prefix frontend ci; npm.cmd run dev  # 관리자 화면 5842
```

공통 로그인 서버(4840)·로그인 화면(5840)·맛다공 서버(4845)도 켜 두어야 합니다. 개발 환경 전체는
`../dagong-matdagong/docs/home-development-setup.md`를 봅니다.
