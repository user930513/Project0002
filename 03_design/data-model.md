# 데이터 모델

- 작성일: 2026-12-02
- 작성: 개발 PM
- DB: PostgreSQL (R-008)
- 상태: **확정** (2026-12-03, D-017·D-018: 테이블 이름 변경, 약어 컬럼명). 테이블은 `04_development/db/01_schema.sql`로 생성

## 테이블 목록

| 테이블 | 설명 | 사용 화면 |
|---|---|---|
| `user_mst` | 사용자 마스터 | SCR-001 ~ SCR-004 |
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
| `reg_dt` / `upd_dt` | 등록일시 / 수정일시 |

## user_mst

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| user_id | bigserial | PK | 자동 번호 |
| email | varchar(255) | NOT NULL, UNIQUE | 로그인 아이디 (R-017) |
| pwd_hash | varchar(255) | NOT NULL | 비밀번호는 해시로만 저장 |
| user_nm | varchar(100) | NOT NULL | 이름 |
| role_cd | varchar(20) | NOT NULL, 기본값 `USER`, `ADMIN`/`USER`만 허용 | 권한 (R-012) |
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
| sort_ord | integer | NOT NULL, 기본값 0 | |
| use_yn | boolean | NOT NULL, 기본값 true | |
| rmk | varchar(500) | | |
| reg_dt | timestamptz | NOT NULL, 기본값 now() | |
| upd_dt | timestamptz | NOT NULL, 기본값 now() | |

## 샘플 데이터 (D-020)

기존 `code_group` 4건을 `cd_mst`로(정렬순서 1~4), 기존 `code_detail` 18건을 `cd_dtl`로 옮깁니다. 기존 `common_code`의 부서 코드 10건은 쓰지 않습니다.

## DB 연결 방식

로그인 처리, 첫 관리자 계정, DB 접속 방식은 `03_design/tech-design.md`에서 정했습니다(D-016).
