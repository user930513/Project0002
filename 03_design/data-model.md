# 데이터 모델

- 작성일: 2026-12-02
- 작성: 개발 PM
- DB: PostgreSQL (R-008)
- 상태: **확정** (2026-12-04, D-032~D-035). 테이블은 `04_development/db/01_schema.sql`로 생성

## 테이블 목록

| 테이블 | 설명 | 사용 화면 |
|---|---|---|
| `user_mst` | 사용자 마스터 | SCR-001 ~ SCR-004 |
| `role_mst` | 롤 마스터 | SCR-007, SCR-006 롤 선택 |
| `user_grp` | 사용자 그룹 | SCR-006 위 grid, SCR-004 그룹 선택 |
| `menu_mst` | 대메뉴 | SCR-008 위 grid, 좌측 메뉴 |
| `menu_dtl` | 소메뉴(화면) | SCR-008 아래 grid, 좌측 메뉴 |
| `menu_user_role` | 그룹별 화면 권한 | SCR-006 아래 grid, 권한 확인 |
| `cd_mst` | 코드 마스터 | SCR-005 위 grid |
| `cd_dtl` | 코드 상세 | SCR-005 아래 grid |

변경 이력 (2026-12-03, D-017): `users` → `user_mst`, `common_code` → `cd_mst`, `cd_dtl` 신규. `code_group`, `code_detail`은 삭제.

## 컬럼 약어 규칙 (D-018)

| 약어 | 뜻 |
|---|---|
| `cd` | 코드 |
| `nm` | 이름 |
| `dtl` | 상세 |
| `mst` | 마스터 |
| `ord` | 순서 |
| `yn` | 여부 (true/false) |
| `rmk` | 비고 |
| `pwd` | 비밀번호 |
| `grp` | 그룹 |
| `lvl` | 레벨 |
| `reg_dt` / `upd_dt` | 등록일시 / 수정일시 |

## user_mst

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| user_id | bigserial | PK | 자동 번호 |
| login_id | varchar(20) | NOT NULL, UNIQUE, CHECK `^[a-z][a-z0-9]{3,19}$` | 로그인 아이디 (R-017, 2026-12-04 추가) |
| email | varchar(255) | NULL 허용, 값이 있으면 UNIQUE(대소문자 무시) | 선택 입력 (2026-12-04 필수 → 선택) |
| login_fail_cnt | integer | NOT NULL, 기본값 0 | 연속 로그인 실패 횟수 (R-028) |
| lock_yn | boolean | NOT NULL, 기본값 false | 계정 잠금 (R-028) |
| pwd_chg_dt | timestamptz | NOT NULL, 기본값 now() | 비밀번호 마지막 변경일시 (R-029) |
| pwd_hash | varchar(255) | NOT NULL | 비밀번호는 해시로만 저장 |
| user_nm | varchar(100) | NOT NULL | 이름 |
| grp_cd | varchar(50) | NOT NULL, 기본값 `DEFAULT`, FK → user_grp.grp_cd (ON DELETE RESTRICT) | 소속 그룹 (R-021, R-024). (2026-12-03) 기존 `role_cd` 컬럼은 삭제 |
| reg_dt | timestamptz | NOT NULL, 기본값 now() | 등록일시 |
| upd_dt | timestamptz | NOT NULL, 기본값 now() | 수정일시 |

## cd_mst

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| cd | varchar(50) | PK | 코드 |
| cd_nm | varchar(100) | NOT NULL | 코드명 |
| sort_ord | integer | NOT NULL, 기본값 0 | 정렬순서 |
| use_yn | boolean | NOT NULL, 기본값 true | 사용여부 |
| rmk | varchar(500) | | 비고 |
| reg_dt | timestamptz | NOT NULL, 기본값 now() | |
| upd_dt | timestamptz | NOT NULL, 기본값 now() | |

## cd_dtl

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| cd | varchar(50) | PK, FK → cd_mst.cd (ON DELETE RESTRICT) | 상세코드가 있으면 코드 삭제 불가 |
| dtl_cd | varchar(50) | PK | 상세코드. 같은 코드 안에서 중복 불가 |
| dtl_cd_nm | varchar(100) | NOT NULL | 상세코드명 |
| cd_val | varchar(100) | | 코드값 (설정값 등, 2026-12-04 추가) |
| sort_ord | integer | NOT NULL, 기본값 0 | |
| use_yn | boolean | NOT NULL, 기본값 true | |
| rmk | varchar(500) | | |
| reg_dt | timestamptz | NOT NULL, 기본값 now() | |
| upd_dt | timestamptz | NOT NULL, 기본값 now() | |

## role_mst (R-023)

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| role_cd | varchar(50) | PK | 롤코드 |
| role_nm | varchar(100) | NOT NULL | 롤명 |
| role_lvl | integer | NOT NULL, 1~9 | 권한 레벨. 숫자가 클수록 높고, 9가 최고 레벨(모든 화면 사용, R-026) |
| sort_ord | integer | NOT NULL, 기본값 0 | |
| use_yn | boolean | NOT NULL, 기본값 true | |
| rmk | varchar(500) | | |
| reg_dt | timestamptz | NOT NULL, 기본값 now() | |
| upd_dt | timestamptz | NOT NULL, 기본값 now() | |

## user_grp (R-021)

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| grp_cd | varchar(50) | PK | 그룹코드 |
| grp_nm | varchar(100) | NOT NULL | 그룹명 |
| role_cd | varchar(50) | NOT NULL, FK → role_mst.role_cd (ON DELETE RESTRICT) | 그룹의 롤 |
| sort_ord | integer | NOT NULL, 기본값 0 | |
| use_yn | boolean | NOT NULL, 기본값 true | |
| rmk | varchar(500) | | |
| reg_dt | timestamptz | NOT NULL, 기본값 now() | |
| upd_dt | timestamptz | NOT NULL, 기본값 now() | |

## menu_mst (대메뉴, R-025)

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| menu_cd | varchar(50) | PK | 메뉴코드 |
| menu_nm | varchar(100) | NOT NULL | 대메뉴명 |
| sort_ord | integer | NOT NULL, 기본값 0 | |
| use_yn | boolean | NOT NULL, 기본값 true | |
| reg_dt | timestamptz | NOT NULL, 기본값 now() | |
| upd_dt | timestamptz | NOT NULL, 기본값 now() | |

## menu_dtl (소메뉴, R-025)

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| menu_cd | varchar(50) | PK, FK → menu_mst.menu_cd (ON DELETE RESTRICT) | 소메뉴가 있으면 대메뉴 삭제 불가 |
| menu_dtl_cd | varchar(50) | PK | 소메뉴코드. 같은 대메뉴 안에서 중복 불가 |
| menu_dtl_nm | varchar(100) | NOT NULL | 소메뉴(화면)명 |
| menu_url | varchar(200) | NOT NULL, UNIQUE, `/`로 시작 | 화면 경로 |
| sort_ord | integer | NOT NULL, 기본값 0 | |
| use_yn | boolean | NOT NULL, 기본값 true | |
| reg_dt | timestamptz | NOT NULL, 기본값 now() | |
| upd_dt | timestamptz | NOT NULL, 기본값 now() | |

## menu_user_role (그룹별 화면 권한, R-021)

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| grp_cd | varchar(50) | PK, FK → user_grp.grp_cd (ON DELETE CASCADE) | 그룹 삭제 시 권한도 삭제 |
| menu_cd | varchar(50) | PK | |
| menu_dtl_cd | varchar(50) | PK | (menu_cd, menu_dtl_cd) FK → menu_dtl (ON DELETE CASCADE). 소메뉴 삭제 시 권한도 삭제 |
| read_yn | boolean | NOT NULL, 기본값 false | 조회 권한 |
| save_yn | boolean | NOT NULL, 기본값 false | 저장 권한. `save_yn`이면 `read_yn`도 true여야 함 (CHECK) |
| reg_dt | timestamptz | NOT NULL, 기본값 now() | |
| upd_dt | timestamptz | NOT NULL, 기본값 now() | |

- 행이 없으면 조회·저장 모두 없음으로 봅니다.

## 권한 기초 데이터 (D-026, 개발 PM 결정)

| 테이블 | 데이터 |
|---|---|
| role_mst | `ADMIN` 관리자 (레벨 9, 정렬 1), `USER` 일반 (레벨 1, 정렬 2) |
| user_grp | `ADMIN_GRP` 관리자 그룹 (롤 ADMIN, 정렬 1), `DEFAULT` 기본 그룹 (롤 USER, 정렬 2) |
| menu_mst | `SYS` 시스템 관리 (정렬 1), `BASE` 기준정보 (정렬 2) |
| menu_dtl | SYS: `USER` 사용자 관리 `/users`, `GRP` 그룹 관리 `/groups`, `ROLE` 롤 관리 `/roles`, `MENU` 메뉴 관리 `/menus` / BASE: `CODE` 코드 관리 `/codes` |
| menu_user_role | `DEFAULT` 그룹: 코드 관리 조회·저장 (지금까지 일반 사용자가 쓰던 범위와 같음) |

- 개발용 관리자(admin@example.com)는 `ADMIN_GRP`, 기존 일반 사용자는 `DEFAULT` 그룹으로 옮깁니다.

## 시스템 설정 코드 (D-032)

| cd_mst | cd_dtl | cd_val | 뜻 |
|---|---|---|---|
| `SYS_CONFIG` 시스템 설정 (정렬 5) | `LOGIN_FAIL_LIMIT` 로그인 실패 허용 횟수 | `5` | 연속 실패가 이 횟수에 이르면 잠금 |
| | `PWD_CHG_CYCLE` 비밀번호 변경 주기(개월) | `12` | 마지막 변경 후 이 개월 수가 지나면 안내 |

- 값이 없거나 1 이상의 정수가 아니면(상세코드 행 삭제·미사용, `SYS_CONFIG` 코드 자체 미사용 포함) 서버는 기본값(5회, 12개월)을 씁니다(D-034).
- 로그인 실패 횟수·잠금이 로그인 시도로 바뀔 때는 `upd_dt`를 갱신하지 않습니다. 관리자가 잠금을 풀어 저장할 때는 갱신합니다(D-034).

## 기존 사용자 이전 (D-032)

- `login_id`는 이메일의 @ 앞부분을 소문자로 바꾸고 영문·숫자만 남긴 값으로 만듭니다(예: admin@example.com → `admin`). 규칙에 맞지 않거나 겹치면 `user` + 사용자 번호(예: `user12`)로 만듭니다.
- `pwd_chg_dt`는 이전 시점(now())으로 넣습니다.
- 아이디는 다음 순서로 정합니다(D-036, D-037).
  1. 이메일 @ 앞부분이 규칙에 맞지 않는 사용자에게 먼저 `user` + 사용자 번호를 줍니다.
  2. 나머지 사용자는 @ 앞부분을 아이디로 쓰되, 1번에서 이미 쓰였거나 다른 사용자와 겹치면 사용자 번호가 작은 사용자가 갖고, 갖지 못한 사용자는 `user` + 사용자 번호가 됩니다.
  3. 그래도 정할 수 없으면 오류로 전부 되돌립니다.
  - 예: 사용자 3(user5@x.com)과 사용자 5(규칙 위반 이메일)가 있으면 사용자 5가 `user5`, 사용자 3이 `user3`이 됩니다.
- 코드값(`cd_val`)을 비우면 NULL로 저장합니다.

## 샘플 데이터 (D-020)

기존 `code_group` 4건을 `cd_mst`로(정렬순서 1~4), 기존 `code_detail` 18건을 `cd_dtl`로 옮깁니다. 기존 `common_code`의 부서 코드 10건은 쓰지 않습니다.

## DB 연결 방식

로그인 처리, 첫 관리자 계정, DB 접속 방식은 `03_design/tech-design.md`에서 정했습니다(D-016).
