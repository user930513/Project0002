# 기본 템플릿 목업 (T-001)

DB 없이 브라우저 메모리(React state)의 가짜 데이터로 동작하는 Next.js 목업입니다.
화면 설계: `03_design/screen-design.md`, 데이터 구조: `03_design/data-model.md`

## 실행 방법

Node.js 22, npm 이 필요합니다.

```bash
cd 04_development/web
npm install
npm run dev        # 개발 서버: http://localhost:3000
```

운영 모드로 확인하려면:

```bash
npm run build
npm run start      # http://localhost:3000
```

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

## 목업 동작 방식 (알아둘 점)

- **데이터는 저장되지 않습니다.** 모든 데이터는 브라우저 메모리에만 있습니다.
  화면 이동(메뉴 클릭) 사이에는 유지되지만, **새로고침하거나 주소창에 직접 주소를 입력하면 처음 데이터로 돌아가고 로그인도 풀립니다.**
- **로그인:** 형식 검증(이메일·비밀번호 필수, 이메일 형식)만 합니다. 통과하면 입력한 값과 관계없이
  가짜 사용자 `홍길동(관리자)` 로 로그인합니다.
- **가짜 사용자:** `admin@example.com` / 비밀번호 `admin1234` / 홍길동 / 관리자.
  - 비밀번호 변경 화면의 "현재 비밀번호"는 이 비밀번호(`admin1234`, 변경했다면 변경한 값)와 비교합니다.
  - 회원가입의 이메일 중복 검사는 이 사용자와 가입한 사용자들을 대상으로 합니다. 가입한 사용자의 권한은 "일반"입니다.
- **grid 편집:** 셀을 더블클릭해서 수정합니다. 행을 클릭해서 고른 뒤 [행 삭제]를 누릅니다.

## 폴더 구조

```
app/
  layout.tsx                 루트 레이아웃 (메모리 저장소 Provider)
  login/, signup/            SCR-001, SCR-002 (단독 화면)
  (main)/layout.tsx          공통 레이아웃 (헤더 + 좌측 메뉴, 로그인 확인)
  (main)/account/password/   SCR-003
  (main)/common-codes/       SCR-004
  (main)/code-groups/        SCR-005
components/                  공통 레이아웃, 안내 문구, 폼·grid 영역 컴포넌트 (CSS Modules)
lib/
  types.ts, mockData.ts      가짜 데이터 (data-model.md 구조)
  MockStore.tsx              메모리 저장소 (React Context)
  editableGrid.ts            grid 편집 공통 규칙(상태 표시, 행 추가·삭제, 저장 전 검증)
  validation.ts              입력 폼 검증 도우미
```

## 사용 라이브러리

- next, react, react-dom (create-next-app 기본)
- ag-grid-community, ag-grid-react (36.3.0)
