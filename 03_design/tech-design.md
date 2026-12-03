# 기술 설계서 (DB 연결·인증·API)

- 작성일: 2026-12-02
- 작성: 개발 PM
- 근거: `02_analysis/requirements.md`, `03_design/screen-design.md`(확정), `03_design/data-model.md`
- 상태: **확정** (개발 PM 결정. 비용이 들지 않는 오픈소스 선택이라 총괄 PM 승인 대상 아님, 4장 참고)

## 1. 구조

```
브라우저 (React 화면)
   │  fetch (JSON)
   ▼
Next.js Route Handlers  (app/api/...)   ← 로그인 확인, 입력 검증, 트랜잭션
   │  node-postgres (pg)
   ▼
PostgreSQL (basetemplate)
```

- 화면과 서버를 하나의 Next.js 프로젝트(`04_development/web`)에서 처리합니다(R-007).
- 화면은 목업의 화면과 동작을 그대로 쓰고, 데이터만 메모리 저장소 대신 API로 가져오고 저장합니다.

## 2. 기술 선택

| 항목 | 선택 | 이유 |
|---|---|---|
| DB 접속 | `pg` (node-postgres), SQL 직접 작성 | 테이블 4개 규모라 ORM 없이도 충분하고, 기본 템플릿으로서 구조가 단순함 |
| 비밀번호 저장 | Node.js 내장 `crypto.scrypt` (솔트 포함 해시) | 추가 라이브러리 없이 안전한 해시 가능 |
| 로그인 유지 | 서명된 쿠키 (Node.js 내장 HMAC-SHA256), `httpOnly`, `sameSite=lax`, 유효 8시간 | 추가 라이브러리·테이블 없이 구현 가능 |
| 서명 키 | 환경변수 `SESSION_SECRET` | 비밀값은 코드·깃에 넣지 않음 |
| DB 접속 정보 | 환경변수 `DATABASE_URL` | 같은 이유 |

새로 추가하는 라이브러리는 `pg`와 `@types/pg`뿐입니다(무료 오픈소스).

## 3. 인증

- **로그인:** 이메일로 사용자를 찾아 비밀번호 해시를 비교합니다. 실패하면 이메일이 없는지 비밀번호가 틀렸는지 구분하지 않고 "이메일 또는 비밀번호가 올바르지 않습니다."를 보여줍니다(SCR-001).
- **회원가입:** 권한은 `USER`. 이메일 중복이면 거절합니다.
- **비밀번호 변경:** 현재 비밀번호를 확인한 뒤 바꿉니다.
- **로그아웃:** 쿠키를 지웁니다.
- **로그인 확인:**
  - API: 로그인 관련 API를 뺀 모든 API는 로그인하지 않았으면 401을 돌려줍니다.
  - 화면: 공통 레이아웃 화면은 로그인하지 않았으면 `/login`으로 보냅니다.
- **권한:** `role_cd`(ADMIN/USER)를 쿠키와 화면 헤더에 표시합니다. 권한별 차이는 사용자 관리 화면이 관리자 전용인 것 하나뿐입니다(R-019).
- **첫 관리자 계정:** `04_development/db/setup.sh`가 개발용 관리자 `admin@example.com`을 만듭니다. 비밀번호는 환경변수 `ADMIN_PASSWORD`(기본값 `admin1234`, 로컬 개발 전용)입니다. 이미 있으면 건너뜁니다.

## 4. 결정 범위

규칙 4장에 따라, 이 문서의 라이브러리 선택은 비용이 없고 방향·우선순위를 바꾸지 않으므로 개발 PM이 결정했습니다.

## 5. API

모든 응답은 JSON. 오류는 `{ "message": "...", "errors": [...] }` 형식.

| 메서드 | 경로 | 내용 |
|---|---|---|
| POST | `/api/auth/login` | 로그인 |
| POST | `/api/auth/logout` | 로그아웃 |
| POST | `/api/auth/signup` | 회원가입 |
| GET | `/api/auth/me` | 현재 사용자 (이름, 이메일, 권한) |
| POST | `/api/auth/password` | 비밀번호 변경 |
| GET | `/api/users?keyword=&roleCd=` | 사용자 조회 (관리자만) |
| POST | `/api/users/save` | 사용자 일괄 저장 `{ updated:[], deleted:[] }` (관리자만, 추가 없음) |
| GET | `/api/codes?keyword=` | 코드(cd_mst) 조회 |
| POST | `/api/codes/save` | 코드 일괄 저장 `{ created:[], updated:[], deleted:[] }` |
| GET | `/api/codes/{cd}/details` | 상세코드(cd_dtl) 조회 |
| POST | `/api/codes/{cd}/details/save` | 상세코드 일괄 저장 |

- **관리자 전용 API** (`/api/users/**`): 쿠키의 권한이 아니라 매번 DB(`user_mst.role_cd`)에서 권한을 확인합니다. 관리자가 아니면 403을 돌려줍니다.
- 본인 계정 삭제와 본인 권한 변경은 서버에서도 거절합니다.

- **일괄 저장:** 한 번의 저장은 하나의 트랜잭션입니다. 하나라도 실패하면 전부 되돌리고, 오류가 난 행을 알려줍니다.
- **검증:** 화면과 같은 검증(필수값, 길이, 중복, 정렬순서 숫자)을 서버에서도 다시 합니다.
- **상세코드가 있는 그룹 삭제:** 서버에서도 막습니다(DB 제약 `ON DELETE RESTRICT`와 함께).
- **수정일시:** 저장할 때 서버가 `now()`로 기록합니다.
