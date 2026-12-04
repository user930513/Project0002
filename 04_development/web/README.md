# 기본 템플릿 웹 (T-003, T-005, T-007, T-011)

사용자·그룹·롤·메뉴·코드를 관리하는 Next.js 앱입니다. 데이터·로그인·화면 권한은 PostgreSQL
(`role_mst`, `user_grp`, `user_mst`, `menu_mst`, `menu_dtl`, `menu_user_role`, `cd_mst`, `cd_dtl`)에 저장합니다.
화면과 동작은 승인된 4차 목업(`04_development/mockup`, D-035)과 같습니다. 목업 전용 요소(목업 안내, D-013 안내, 메모리 저장소, 목업 확인용 계정 상태)는 없습니다.

- 화면 설계: `03_design/screen-design.md`
- 데이터 구조: `03_design/data-model.md`
- 구조·인증·API: `03_design/tech-design.md`

## 실행 방법

Node.js 22, npm, PostgreSQL 16 이 필요합니다. 아래 명령은 저장소 최상위 폴더에서 실행합니다.

### 1. DB 준비

```bash
./04_development/db/setup.sh
```

- PostgreSQL을 켜고 DB `basetemplate`, 계정 `basetemplate`, 테이블 8개, 권한 기초 데이터(롤·그룹·메뉴·화면 권한), 코드 샘플, 시스템 설정 코드(`SYS_CONFIG`)를 만듭니다.
  T-005 구조의 DB(`user_mst.role_cd`)면 사용자를 그룹으로 옮기고, 이메일 로그인 구조(T-007)의 DB 면 사용자에게 로그인 아이디를 만들어 옮깁니다(`04_development/db/README.md`).
- 개발용 관리자 계정(아이디 `admin`, 홍길동, 관리자 그룹)을 만듭니다. 비밀번호는 환경변수 `ADMIN_PASSWORD`, 없으면 `admin1234` 입니다(로컬 개발 전용).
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
npm ci
npm run dev        # 개발 서버: http://localhost:3000
```

운영 모드로 확인하려면:

```bash
npm run build
npm run start      # http://localhost:3000
```

아이디 `admin` / `admin1234`(또는 `ADMIN_PASSWORD` 로 정한 값)로 로그인합니다.
관리자 계정이 모두 잠겼으면 `./04_development/db/unlock-user.sh admin` 으로 풉니다.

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
| SCR-004 | 사용자 관리 (1-grid) | `/users` |
| SCR-005 | 코드 관리 (2-grid) | `/codes` |
| SCR-006 | 그룹 관리 (2-grid: 그룹 + 그룹별 화면 권한) | `/groups` |
| SCR-007 | 롤 관리 (1-grid) | `/roles` |
| SCR-008 | 메뉴 관리 (2-grid: 대메뉴 + 소메뉴) | `/menus` |

- 좌측 메뉴는 DB 의 대메뉴·소메뉴 중 로그인 사용자가 조회 권한을 가진 화면만 보여 줍니다. 현재 화면이 속한 대메뉴가 펼쳐져 있고, 대메뉴를 눌러 펼치고 접습니다.
- 로그인 후와 `/` 는 조회 권한이 있는 첫 화면(대메뉴 정렬순서 → 소메뉴 정렬순서)으로 보냅니다. 쓸 수 있는 화면이 없으면 "사용할 수 있는 화면이 없습니다. 관리자에게 문의하세요."를 보여 줍니다.
- 조회 권한이 없는 화면에 주소로 들어오면 첫 허용 화면으로 보냅니다. 조회 권한만 있으면 버튼이 없고 편집할 수 없습니다.
- 로그인하지 않았으면 `/login` 으로 보냅니다.
- 비밀번호 변경 주기가 지났으면 공통 레이아웃 본문 위에 "비밀번호를 변경한 지 N개월이 지났습니다. 비밀번호를 변경해 주세요. [비밀번호 변경]"을
  비밀번호를 바꿀 때까지 모든 화면에 표시합니다(R-029, N 은 설정값).

## 동작 방식 (알아둘 점)

- **로그인 (SCR-001):** 아이디(앞뒤 공백 제거·소문자로 바꿔 찾음)와 비밀번호. 비밀번호는 scrypt 해시로만 저장합니다.
  로그인하면 서명된 쿠키(`httpOnly`, `sameSite=lax`, 8시간)로 로그인을 유지합니다.
  로그인하지 않았으면 화면은 `/login` 으로 보내고(`proxy.ts`), API 는 401 을 돌려줍니다.
  실패 문구는 아이디가 없는지 비밀번호가 틀렸는지 구분하지 않습니다("아이디 또는 비밀번호가 올바르지 않습니다.").
- **로그인 실패 잠금 (R-028):** 있는 아이디로 비밀번호가 틀리면 연속 실패 횟수(`login_fail_cnt`)를 1 올리고, 허용 횟수
  (`SYS_CONFIG`/`LOGIN_FAIL_LIMIT`, 기본 5)에 이르면 잠급니다(`lock_yn`). 잠긴 계정은 비밀번호가 맞아도 로그인되지 않고
  "로그인 실패 횟수를 초과하여 계정이 잠겼습니다. 관리자에게 문의하세요."를 보여 줍니다(잠기는 순간의 실패에도). 잠긴 상태의 시도는 횟수를 올리지 않고,
  성공하면 0 으로 되돌립니다. 이 처리는 한 트랜잭션에서 사용자 행을 잠그고(`SELECT ... FOR UPDATE`) 하므로 동시 요청에도 횟수가 정확합니다.
  로그인 시도로 바뀌는 실패 횟수·잠금은 수정일시를 바꾸지 않습니다(D-034).
- **잠긴 사용자의 로그인 유지:** 모든 로그인 필요 API(`withUser`)가 요청마다 DB 에서 사용자를 확인해, 지워졌거나 잠겼으면 401 과 함께 쿠키를 지웁니다.
  화면은 401 을 받으면 `/login` 으로 갑니다.
- **잠금 해제:** 사용자 관리에서 잠긴 행의 잠금 칸을 "정상"으로 바꿔 저장하면 잠금이 풀리고 실패 횟수가 0 이 됩니다(수정일시 갱신).
  관리자가 잠그는 기능은 없고, API 로 잠김(`lockYn: true`)으로 바꾸는 요청은 거절합니다. DB 에서 직접 풀 때는 `04_development/db/unlock-user.sh <아이디>`.
- **시스템 설정값:** `lib/server/sysConfig.ts` 가 요청마다 `cd_dtl`(`SYS_CONFIG`)의 코드값을 읽습니다. 그래서 코드 관리에서 바꾸면 다음 요청부터 반영됩니다.
  값이 없거나 1 이상의 정수가 아니면(상세코드 행 삭제·미사용, `SYS_CONFIG` 코드 미사용 포함) 기본값(5회, 12개월)을 씁니다(D-034).
- **비밀번호 변경 주기 (R-029):** `pwd_chg_dt` + 주기(개월, `PWD_CHG_CYCLE`) ≤ 지금이면 `GET /api/auth/me` 가 `pwdChangeDue: true` 와
  주기(`pwdChgCycle`)를 돌려주고 화면이 안내를 표시합니다. 회원가입·비밀번호 변경 때 `pwd_chg_dt = now()` 이고, 비밀번호를 바꾸면 안내가 바로 사라집니다.
- **회원가입 (SCR-002):** 아이디(필수, 영문 소문자로 시작하는 영문 소문자+숫자 4~20자, 중복 불가. 대문자는 바꾸지 않고 형식 오류, D-034), 이름,
  이메일(선택. 입력하면 형식·중복 검사, 대소문자 무시, 소문자로 저장), 비밀번호(8자 이상)·확인. 서버도 같게 검사합니다.
  가입한 사용자는 기본 그룹(`DEFAULT`)에 들어갑니다. 기초 데이터에서 기본 그룹은 코드 관리 화면만 조회·저장할 수 있습니다.
  새 사용자는 회원가입으로만 만듭니다(사용자 관리에는 행 추가가 없음, D-019).
- **화면 권한:** 사용자 → 그룹(`user_mst.grp_cd`) → 롤(`user_grp.role_cd`) → 레벨(`role_mst.role_lvl`). 레벨 9(최고)는 모든 화면을 조회·저장합니다.
  그 밖에는 `menu_user_role` 의 조회(`read_yn`)·저장(`save_yn`)을 따릅니다. 그룹·롤이 사용 안 함이면 권한이 없고, 대메뉴·소메뉴가 사용 안 함이면
  누구도 그 화면을 쓸 수 없습니다(메뉴 관리 화면만 예외). 판단은 `lib/server/permission.ts` 한 곳에서 합니다.
- **권한 확인 시점:** 쿠키에는 사용자 ID 만 있고 권한은 담지 않습니다. API 는 요청마다 DB 에서 권한을 확인하고 없으면 403 을 돌려줍니다
  (`withScreen`, API 와 화면의 대응은 `API_ACCESS`). 화면은 이동할 때마다, 그리고 관리 화면에서 저장한 뒤 메뉴·권한을 다시 읽습니다.
  그래서 권한을 바꾸면 로그인 유지 중인 사용자에게도 바로 적용됩니다.
- **본인·핵심 보호 (D-028, D-029):** 화면에서 막고, API 로 직접 보내도 서버가 거절합니다(400, DB 는 바뀌지 않음).
  - 본인 계정 삭제, 본인 그룹 변경, 본인 그룹 삭제·롤 변경·사용 안 함, 본인 그룹의 롤 삭제·레벨 변경·사용 안 함, 본인 그룹의 그룹 관리 저장 권한 끄기
  - 기본 그룹(`DEFAULT`) 삭제, 사용자가 있는 그룹 삭제, 그룹이 있는 롤 삭제, 소메뉴가 있는 대메뉴 삭제
  - 그룹 관리·메뉴 관리 소메뉴의 삭제·경로 변경·사용 안 함, 그 소메뉴가 속한 대메뉴의 사용 안 함
  - 최고 레벨 그룹의 화면 권한은 잠겨 있고(모든 화면 사용), 서버도 그 저장을 거절합니다(D-031). 저장 권한은 조회 권한이 있어야 줄 수 있습니다.
- **grid 저장:** 한 번의 [저장]은 트랜잭션 하나입니다. 서버도 화면과 같은 검증(필수값, 길이, 중복, 정렬순서 0 이상 최대 9자리 정수, 레벨 1~9 정수(화면은 값을 고치지 않고 오류 표시),
  코드값 최대 100자, 메뉴 경로 형식, 삭제 제한, 위의 보호 규칙)을 하고, 하나라도 틀리면 전부 저장하지 않고 오류 행을 화면에 표시합니다. 수정일시는 서버가 저장 시각으로 기록합니다.
- **정수 칸 (R-030):** 롤 레벨과 모든 grid 의 정렬순서는 공통 편집기(`lib/editableGrid.ts` 의 `IntegerCellEditor`, `integerColumn`)를 씁니다.
  숫자(0~9)만 들어가고 소수점·부호·문자는 키 입력·붙여넣기 모두 막습니다. 범위는 편집기가 고치지 않고 저장할 때 검사합니다.
- **콤보 (R-031):** 코드값 칸(사용자 그룹, 그룹 롤, 사용여부, 잠금 해제)은 grid 선택 편집기, 검색 조건(사용자 관리 그룹·잠금, 그룹 관리 롤)은 select 입니다.
  서버도 목록 밖 값을 거절합니다(저장: 없는·미사용 그룹/롤, 사용여부·잠금이 boolean 아님, 잠금을 잠김으로 / 조회: 없는 그룹·롤, 잠금 값이 `true`·`false`·빈 값 아님 → 400).
- **조회 순서:** 코드·상세코드는 정렬순서, 코드 순. 사용자는 등록 순(`user_id`), 롤·그룹·메뉴는 정렬순서, 코드 순입니다.
  사용자의 아이디/이름/이메일 검색은 대소문자를 구분하지 않습니다(D-031).
- **화면 이동(D-021):** `next.config.ts` 의 `cacheComponents`·`partialPrefetching` 을 껐습니다(목업과 같음). 켜져 있으면 다녀간 화면이 숨겨진 채 남았다가
  다시 보일 때 grid 가 처음 렌더링 때의 데이터로 다시 만들어져 DB 와 다르게 보였습니다(T-005 에서 재현: 다녀온 뒤 grid 가 빈 상태).
  지금은 다른 화면에 다녀오면 화면이 새로 그려지고 grid 는 DB 에서 다시 조회합니다. 검색어와 저장하지 않은 변경은 남지 않습니다(떠날 때 확인 창, D-014).

## API

`03_design/tech-design.md` 5장과 같습니다. 오류 응답은 `{ "message": "...", "errors": [...] }` 형식입니다.

| 메서드 | 경로 | 내용 |
|---|---|---|
| POST | `/api/auth/login` | 로그인 `{ loginId, password }`. 실패·잠금은 401 과 문구 |
| POST | `/api/auth/logout` | 로그아웃 |
| POST | `/api/auth/signup` | 회원가입 `{ loginId, name, email, password, passwordConfirm }` (email 은 빈 값 가능). 중복은 409 |
| GET | `/api/auth/me` | 현재 사용자 (아이디, 이름, 이메일, 그룹, 롤, 비밀번호 변경 안내 `pwdChangeDue`·주기 `pwdChgCycle`) |
| GET | `/api/auth/menus` | 현재 사용자의 좌측 메뉴와 화면별 권한 `{ menus, screens }` |
| POST | `/api/auth/password` | 비밀번호 변경 |
| GET | `/api/users?keyword=&grpCd=&lockYn=` | 사용자 조회 (`keyword`: 아이디·이름·이메일, `grpCd`: 빈 값=전체, `lockYn`: `true`/`false`/빈 값=전체) |
| POST | `/api/users/save` | 사용자 일괄 저장 `{ updated:[{ userId, userNm, grpCd, lockYn? }], deleted:[{ userId }] }` (추가 없음. `lockYn` 은 잠금 해제할 때 `false`, 보내지 않으면 그대로) |
| GET | `/api/codes?keyword=` | 코드(cd_mst) 조회 (코드별 상세코드 수 `dtlCount` 포함) |
| POST | `/api/codes/save` | 코드 일괄 저장 `{ created:[], updated:[], deleted:[] }` |
| GET | `/api/codes/{cd}/details` | 상세코드(cd_dtl) 조회 (코드값 `cdVal` 포함, 없으면 빈 값) |
| POST | `/api/codes/{cd}/details/save` | 상세코드 일괄 저장 |
| GET | `/api/groups?keyword=&roleCd=` | 그룹(user_grp) 조회 (`roleCd`: 빈 값=전체. 그룹별 사용자 수 `userCount` 포함) |
| POST | `/api/groups/save` | 그룹 일괄 저장 |
| GET | `/api/groups/{grpCd}/menus` | 그룹의 화면 권한 (사용 중인 소메뉴 전부, 권한 행이 없으면 false) |
| POST | `/api/groups/{grpCd}/menus/save` | 화면 권한 저장 `{ updated:[{ menuCd, menuDtlCd, readYn, saveYn }] }` |
| GET | `/api/roles?keyword=` | 롤(role_mst) 조회 (롤별 그룹 수 `grpCount` 포함) |
| POST | `/api/roles/save` | 롤 일괄 저장 |
| GET | `/api/menus?keyword=` | 대메뉴(menu_mst) 조회 (`dtlCount`, 핵심 화면 포함 여부 `hasCoreDtl` 포함) |
| POST | `/api/menus/save` | 대메뉴 일괄 저장 |
| GET | `/api/menus/{menuCd}/details` | 소메뉴(menu_dtl) 조회 |
| POST | `/api/menus/{menuCd}/details/save` | 소메뉴 일괄 저장 |

- 각 API 에 필요한 화면 권한은 `lib/server/permission.ts` 의 `API_ACCESS` 에 있습니다. 조회 API 는 그 화면의 조회 권한, 저장 API 는 저장 권한이 필요합니다.
  그룹 목록은 사용자 관리(그룹 선택)에서, 롤 목록은 그룹 관리(롤 선택)에서도 조회할 수 있습니다.
- 필드 이름은 테이블 컬럼 이름을 camelCase 로 바꾼 것입니다(예: `cd_nm` ↔ `cdNm`, `login_id` ↔ `loginId`, `cd_val` ↔ `cdVal`). 비밀번호 해시는 내보내지 않습니다.
- 일괄 저장의 `deleted` 는 키만 보냅니다. 예: `{ "deleted": [{ "cd": "REGION" }] }`, `{ "deleted": [{ "userId": 3 }] }`
- 저장 검증 오류는 400 과 함께 `errors: [{ section, index, key, message }]` 로 오류 행을 알려줍니다.
- 로그인하지 않았거나 계정이 잠겼으면 401, 화면 권한이 없으면 403 입니다. 검색 조건이 목록 밖 값이면 400 입니다.

## 폴더 구조

```
proxy.ts                     로그인하지 않은 화면 요청을 /login 으로 보냄
app/
  layout.tsx                 루트 레이아웃
  login/, signup/            SCR-001, SCR-002 (단독 화면)
  (main)/layout.tsx          공통 레이아웃 (헤더 + DB 좌측 메뉴, 권한 없는 화면은 첫 허용 화면으로)
  (main)/page.tsx            `/`: 첫 허용 화면으로 이동, 없으면 안내
  (main)/account/password/   SCR-003
  (main)/users/              SCR-004
  (main)/codes/              SCR-005
  (main)/groups/             SCR-006
  (main)/roles/              SCR-007
  (main)/menus/              SCR-008
  api/                       Route Handlers (위 API 목록)
components/                  공통 레이아웃, 폼·grid 영역 컴포넌트 (CSS Modules)
lib/
  types.ts                   화면·API 데이터 타입 (data-model.md 구조)
  api.ts                     화면에서 API 호출
  codeRules.ts               코드·상세코드 행 검증 규칙 (화면·서버 공용)
  userRules.ts               사용자 행 검증 규칙·잠금 해제 문구 (화면·서버 공용)
  permissionRules.ts         권한 규칙 상수·문구, 롤 레벨·메뉴 경로 검증 (화면·서버 공용)
  editableGrid.ts            grid 편집 공통 규칙(상태 표시, 행 추가·삭제, 저장 전 검증, 저장 요청)
  validation.ts              입력 폼 검증 도우미, 아이디 규칙, 로그인 문구 (화면·서버 공용)
  server/                    서버 전용: DB 접속(pg), 비밀번호 해시, 서명 쿠키, 화면 권한 확인(permission.ts), 시스템 설정값(sysConfig.ts),
                             일괄 저장(codeSave·userSave·authSave·groupMenuSave), 환경변수 확인
```

## 사용 라이브러리

- next, react, react-dom (create-next-app 기본)
- ag-grid-community, ag-grid-react (36.3.0)
- pg, @types/pg (PostgreSQL 접속)
