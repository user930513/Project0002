# 데이터 모델

- 작성일: 2026-12-02
- 작성: 개발 PM
- DB: PostgreSQL (R-008)
- 상태: **초안**. 목업 단계에서는 이 구조를 따르는 가짜 데이터를 쓰고, 목업 승인 후 실제 테이블을 만듭니다.

## 테이블 목록

| 테이블 | 설명 | 사용 화면 |
|---|---|---|
| `users` | 사용자 | SCR-001 ~ SCR-003 |
| `common_code` | 공통코드 (단순 목록) | SCR-004 |
| `code_group` | 코드그룹 (마스터) | SCR-005 위 grid |
| `code_detail` | 상세코드 (디테일) | SCR-005 아래 grid |

## users

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | bigserial | PK | |
| email | varchar(255) | NOT NULL, UNIQUE | 로그인 아이디 (R-017) |
| password_hash | varchar(255) | NOT NULL | 비밀번호는 해시로만 저장 |
| name | varchar(100) | NOT NULL | |
| role | varchar(20) | NOT NULL, 기본값 `USER` | `ADMIN` / `USER` (R-012) |
| created_at | timestamptz | NOT NULL, 기본값 now() | |
| updated_at | timestamptz | NOT NULL, 기본값 now() | |

## common_code

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| code | varchar(50) | PK | |
| code_name | varchar(100) | NOT NULL | |
| sort_order | integer | NOT NULL, 기본값 0 | |
| use_yn | boolean | NOT NULL, 기본값 true | 사용여부 |
| remark | varchar(500) | | 비고 |
| created_at | timestamptz | NOT NULL, 기본값 now() | |
| updated_at | timestamptz | NOT NULL, 기본값 now() | |

## code_group

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| group_code | varchar(50) | PK | |
| group_name | varchar(100) | NOT NULL | |
| use_yn | boolean | NOT NULL, 기본값 true | |
| remark | varchar(500) | | |
| created_at | timestamptz | NOT NULL, 기본값 now() | |
| updated_at | timestamptz | NOT NULL, 기본값 now() | |

## code_detail

| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| group_code | varchar(50) | PK, FK → code_group (ON DELETE RESTRICT) | 상세코드가 있으면 그룹 삭제 불가 |
| code | varchar(50) | PK | 그룹 안에서 중복 불가 |
| code_name | varchar(100) | NOT NULL | |
| sort_order | integer | NOT NULL, 기본값 0 | |
| use_yn | boolean | NOT NULL, 기본값 true | |
| remark | varchar(500) | | |
| created_at | timestamptz | NOT NULL, 기본값 now() | |
| updated_at | timestamptz | NOT NULL, 기본값 now() | |

## DB 연결 단계에서 정할 것

- 로그인 처리 방식(세션 저장 방법, 사용할 인증 라이브러리)
- 첫 관리자 계정을 만드는 방법
- DB 접속 라이브러리(ORM 사용 여부)
