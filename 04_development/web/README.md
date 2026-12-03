# 기본 템플릿 웹 (T-003, T-005)

사용자·코드를 관리하는 Next.js 앱입니다. 데이터와 로그인은 PostgreSQL(`user_mst`, `cd_mst`, `cd_dtl`)에 저장합니다.
화면과 동작은 승인된 2차 목업(`04_development/mockup`, D-022)과 같습니다. 목업 전용 요소(목업 안내, D-013 안내, 메모리 저장소)는 없습니다.

- 화면 설계: `03_design/screen-design.md`
- 데이터 구조: `03_design/data-model.md`
- 구조·인증·API: `03_design/tech-design.md`

## 실행 방법

Node.js 22, npm, PostgreSQL 16 이 필요합니다. 아래 명령은 저장소 최상위 폴더에서 실행합니다.

### 1. DB 준비

```bash
./04_development/db/setup.sh
```

- PostgreSQL을 켜고 DB `basetemplate`, 계정 `basetemplate`, 테이블(`user_mst`, `cd_mst`, `cd_dtl`), 샘플 데이터를 만듭니다.
  예전 구조의 테이블(`users`, `common_code`, `code_group`, `code_detail`)이 있으면 지웁니다.
- 개발용 관리자 계정 `admin@example.com`(홍길동, 관리자)을 만듭니다. 비밀번호는 환경변수 `ADMIN_PASSWORD`, 없으면 `admin1234` 입니다(로컬 개발 전용).
  이미 있으면 건너뜁니다. 예: `ADMIN_PASSWORD=다른비밀번호 ./04_development/db/setup.sh`
- 여러 번 실행해도 안전합니다. 자세한 내용은 `04_development/db/README.md` 를 봅니다.

### 2. 환경변수

```bash
cd 04_development/web
cp .env.example .env.local
```

`.env.local` 에 값을 채웁니다. 이 파일은 커밋하지 않습니다(`.gitignore`).

| 이름 | 내용 |
|---|---|
| `DATABASE_URL` | PostgreSQL 접속 정보. setup.sh 기본값이면 `postgresql://basetemplate:local_dev_only@localhost:5432/basetemplate` |
| `SESSION_SECRET` | 로그인 쿠키 서명 키. 긴 임의 값을 넣습니다. 예: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

두 값 중 하나라도 없으면 `npm run dev`, `npm run start` 가 `[설정 오류] 필수 환경변수가 없습니다: ...` 를 출력하고 멈춥니다.

### 3. 실행

```bash
npm install
npm run dev        # 개발 서버: http://localhost:3000
```

운영 모드로 확인하려면:

```bash
npm run build
npm run start      # http://localhost:3000
```

`admin@example.com` / `admin1234`(또는 `ADMIN_PASSWORD` 로 정한 값)로 로그인합니다.

검사:

```bash
npm run lint
npm run build
```

## 화면

| ID | 화면 | 경로 |
|---|---|---|
| SCR-001 | 로그인 | `/login` |
| SCR-002 | 회원가입 | `/signup` |
| SCR-003 | 비밀번호 변경 | `/account/password` |
| SCR-004 | 사용자 관리 (1-grid, 관리자만) | `/users` |
| SCR-005 | 코드 관리 (2-grid) | `/codes` |

`/` 로 들어오면 `/codes` 로 보내고, 로그인하지 않았으면 `/login` 으로 보냅니다. 로그인하면 `/codes` 로 이동합니다.
사용자 관리 메뉴는 관리자에게만 보이고, 일반 사용자가 `/users` 로 들어오면 `/codes` 로 보냅니다.

## 동작 방식 (알아둘 점)

- **로그인:** 비밀번호는 scrypt 해시로만 저장합니다. 로그인하면 서명된 쿠키(`httpOnly`, `sameSite=lax`, 8시간)로 로그인을 유지합니다.
  로그인하지 않았으면 화면은 `/login` 으로 보내고(`proxy.ts`), API 는 401 을 돌려줍니다.
- **회원가입:** 가입한 사용자의 권한은 "일반"(USER)입니다. 권한별 차이는 사용자 관리 화면이 관리자 전용인 것 하나뿐입니다(R-019).
  새 사용자는 회원가입으로만 만듭니다(사용자 관리에는 행 추가가 없음, D-019).
- **관리자 전용 API (`/api/users/**`):** 쿠키의 권한이 아니라 요청마다 DB(`user_mst.role_cd`)에서 권한을 확인하고, 관리자가 아니면 403 을 돌려줍니다.
  그래서 관리자에서 일반으로 바뀐 사용자는 로그인 유지 중이어도 바로 막힙니다. 화면에는 "관리자만 사용할 수 있습니다."를 표시합니다.
- **본인 계정 보호:** 로그인한 본인 계정은 삭제할 수 없고 본인 권한도 바꿀 수 없습니다. 화면에서 막고, API 로 직접 보내도 서버가 거절합니다(400, DB 는 바뀌지 않음). 본인 이름은 바꿀 수 있습니다.
- **grid 저장:** 한 번의 [저장]은 트랜잭션 하나입니다. 서버도 화면과 같은 검증(필수값, 길이, 중복, 정렬순서 숫자, 상세코드가 있는 코드 삭제 금지, 본인 삭제·권한 변경 금지)을 하고,
  하나라도 틀리면 전부 저장하지 않고 오류 행을 화면에 표시합니다. 수정일시는 서버가 저장 시각으로 기록합니다.
- **조회 순서:** 코드·상세코드는 정렬순서, 코드 순. 사용자는 등록 순(`user_id`)입니다.
- **화면 이동(D-021):** `next.config.ts` 의 `cacheComponents`·`partialPrefetching` 을 껐습니다(목업과 같음). 켜져 있으면 다녀간 화면이 숨겨진 채 남았다가
  다시 보일 때 grid 가 처음 렌더링 때의 데이터로 다시 만들어져 DB 와 다르게 보였습니다(T-005 에서 재현: 다녀온 뒤 grid 가 빈 상태).
  지금은 다른 화면에 다녀오면 화면이 새로 그려지고 grid 는 DB 에서 다시 조회합니다. 검색어와 저장하지 않은 변경은 남지 않습니다(떠날 때 확인 창, D-014).

## API

`03_design/tech-design.md` 5장과 같습니다. 오류 응답은 `{ "message": "...", "errors": [...] }` 형식입니다.

| 메서드 | 경로 | 내용 |
|---|---|---|
| POST | `/api/auth/login` | 로그인 |
| POST | `/api/auth/logout` | 로그아웃 |
| POST | `/api/auth/signup` | 회원가입 |
| GET | `/api/auth/me` | 현재 사용자 (이름, 이메일, 권한) |
| POST | `/api/auth/password` | 비밀번호 변경 |
| GET | `/api/users?keyword=&roleCd=` | 사용자 조회 (관리자만. `roleCd`: `ADMIN`/`USER`/빈 값=전체, `keyword`: 이메일·이름) |
| POST | `/api/users/save` | 사용자 일괄 저장 `{ updated:[{ userId, userNm, roleCd }], deleted:[{ userId }] }` (관리자만, 추가 없음) |
| GET | `/api/codes?keyword=` | 코드(cd_mst) 조회 (코드별 상세코드 수 `dtlCount` 포함) |
| POST | `/api/codes/save` | 코드 일괄 저장 `{ created:[], updated:[], deleted:[] }` |
| GET | `/api/codes/{cd}/details` | 상세코드(cd_dtl) 조회 |
| POST | `/api/codes/{cd}/details/save` | 상세코드 일괄 저장 |

- 필드 이름은 테이블 컬럼 이름을 camelCase 로 바꾼 것입니다(예: `cd_nm` ↔ `cdNm`, `dtl_cd` ↔ `dtlCd`, `user_nm` ↔ `userNm`). 비밀번호 해시는 내보내지 않습니다.
- 일괄 저장의 `deleted` 는 키만 보냅니다. 예: `{ "deleted": [{ "cd": "REGION" }] }`, `{ "deleted": [{ "userId": 3 }] }`
- 저장 검증 오류는 400 과 함께 `errors: [{ section, index, key, message }]` 로 오류 행을 알려줍니다.
- 로그인하지 않았으면 401, 사용자 API 를 관리자가 아닌 사용자가 부르면 403 입니다.

## 폴더 구조

```
proxy.ts                     로그인하지 않은 화면 요청을 /login 으로 보냄
app/
  layout.tsx                 루트 레이아웃
  login/, signup/            SCR-001, SCR-002 (단독 화면)
  (main)/layout.tsx          공통 레이아웃 (헤더 + 좌측 메뉴, 사용자 관리 메뉴는 관리자만)
  (main)/account/password/   SCR-003
  (main)/users/              SCR-004
  (main)/codes/              SCR-005
  api/                       Route Handlers (위 API 목록)
components/                  공통 레이아웃, 폼·grid 영역 컴포넌트 (CSS Modules)
lib/
  types.ts                   화면·API 데이터 타입 (data-model.md 구조)
  api.ts                     화면에서 API 호출
  codeRules.ts               코드·상세코드 행 검증 규칙 (화면·서버 공용)
  userRules.ts               사용자 행 검증 규칙 (화면·서버 공용)
  editableGrid.ts            grid 편집 공통 규칙(상태 표시, 행 추가·삭제, 저장 전 검증, 저장 요청)
  validation.ts              입력 폼 검증 도우미 (화면·서버 공용)
  server/                    서버 전용: DB 접속(pg), 비밀번호 해시, 서명 쿠키, 관리자 권한 확인, 일괄 저장, 환경변수 확인
```

## 사용 라이브러리

- next, react, react-dom (create-next-app 기본)
- ag-grid-community, ag-grid-react (36.3.0)
- pg, @types/pg (PostgreSQL 접속)
