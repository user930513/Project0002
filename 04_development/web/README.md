# 기본 템플릿 웹 (T-003)

공통코드·코드그룹을 관리하는 Next.js 앱입니다. 데이터와 로그인은 PostgreSQL에 저장합니다.
화면과 동작은 승인된 목업(T-001, T-002)과 같습니다.

- 화면 설계: `03_design/screen-design.md`
- 데이터 구조: `03_design/data-model.md`
- 구조·인증·API: `03_design/tech-design.md`

## 실행 방법

Node.js 22, npm, PostgreSQL 16 이 필요합니다. 아래 명령은 저장소 최상위 폴더에서 실행합니다.

### 1. DB 준비

```bash
./04_development/db/setup.sh
```

- PostgreSQL을 켜고 DB `basetemplate`, 계정 `basetemplate`, 테이블, 샘플 데이터를 만듭니다.
- 개발용 관리자 계정 `admin@example.com` 을 만듭니다. 비밀번호는 환경변수 `ADMIN_PASSWORD`, 없으면 `admin1234` 입니다(로컬 개발 전용).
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
| SCR-004 | 공통코드 관리 (1-grid) | `/common-codes` |
| SCR-005 | 코드그룹 관리 (2-grid) | `/code-groups` |

`/` 로 들어오면 `/common-codes` 로 보내고, 로그인하지 않았으면 `/login` 으로 보냅니다.

## 동작 방식 (알아둘 점)

- **로그인:** 비밀번호는 scrypt 해시로만 저장합니다. 로그인하면 서명된 쿠키(`httpOnly`, `sameSite=lax`, 8시간)로 로그인을 유지합니다.
  로그인하지 않았으면 화면은 `/login` 으로 보내고(`proxy.ts`), API 는 401 을 돌려줍니다.
- **회원가입:** 가입한 사용자의 권한은 "일반"(USER)입니다. 권한별 기능 차이는 없습니다(R-018).
- **grid 저장:** 한 번의 [저장]은 트랜잭션 하나입니다. 서버도 화면과 같은 검증(필수값, 길이, 중복, 정렬순서 숫자, 상세코드가 있는 그룹 삭제 금지)을 하고,
  하나라도 틀리면 전부 저장하지 않고 오류 행을 화면에 표시합니다. 수정일시는 서버가 저장 시각으로 기록합니다.
- **조회 순서:** 공통코드·상세코드는 정렬순서, 코드 순. 코드그룹은 그룹코드 순입니다.
- **화면 상태 유지:** 메뉴로 다른 화면에 다녀오면 보던 grid 내용이 그대로 남아 있습니다(Next.js 가 화면 상태를 보존). DB의 최신 내용은 [조회]로 다시 가져옵니다.

## API

`03_design/tech-design.md` 5장과 같습니다. 오류 응답은 `{ "message": "...", "errors": [...] }` 형식입니다.

| 메서드 | 경로 | 내용 |
|---|---|---|
| POST | `/api/auth/login` | 로그인 |
| POST | `/api/auth/logout` | 로그아웃 |
| POST | `/api/auth/signup` | 회원가입 |
| GET | `/api/auth/me` | 현재 사용자 (이름, 이메일, 권한) |
| POST | `/api/auth/password` | 비밀번호 변경 |
| GET | `/api/common-codes?keyword=&useYn=` | 공통코드 조회 (`useYn`: `Y`/`N`/빈 값=전체) |
| POST | `/api/common-codes/save` | 공통코드 일괄 저장 `{ created:[], updated:[], deleted:[] }` |
| GET | `/api/code-groups?keyword=` | 코드그룹 조회 (그룹별 상세코드 수 `detailCount` 포함) |
| POST | `/api/code-groups/save` | 코드그룹 일괄 저장 |
| GET | `/api/code-groups/{groupCode}/details` | 상세코드 조회 |
| POST | `/api/code-groups/{groupCode}/details/save` | 상세코드 일괄 저장 |

- 일괄 저장의 `deleted` 는 키만 보냅니다. 예: `{ "deleted": [{ "code": "DEPT_OPS" }] }`
- 저장 검증 오류는 400 과 함께 `errors: [{ section, index, key, message }]` 로 오류 행을 알려줍니다.

## 폴더 구조

```
proxy.ts                     로그인하지 않은 화면 요청을 /login 으로 보냄
app/
  layout.tsx                 루트 레이아웃
  login/, signup/            SCR-001, SCR-002 (단독 화면)
  (main)/layout.tsx          공통 레이아웃 (헤더 + 좌측 메뉴)
  (main)/account/password/   SCR-003
  (main)/common-codes/       SCR-004
  (main)/code-groups/        SCR-005
  api/                       Route Handlers (위 API 목록)
components/                  공통 레이아웃, 폼·grid 영역 컴포넌트 (CSS Modules)
lib/
  types.ts                   화면·API 데이터 타입 (data-model.md 구조)
  api.ts                     화면에서 API 호출
  codeRules.ts               코드성 행 검증 규칙 (화면·서버 공용)
  editableGrid.ts            grid 편집 공통 규칙(상태 표시, 행 추가·삭제, 저장 전 검증, 저장 요청)
  validation.ts              입력 폼 검증 도우미 (화면·서버 공용)
  server/                    서버 전용: DB 접속(pg), 비밀번호 해시, 서명 쿠키, 일괄 저장, 환경변수 확인
```

## 사용 라이브러리

- next, react, react-dom (create-next-app 기본)
- ag-grid-community, ag-grid-react (36.3.0)
- pg, @types/pg (PostgreSQL 접속)
