# db

클라우드 세션 VM에 설치된 PostgreSQL 16에 기본 템플릿 DB를 만듭니다. (로컬 개발 전용)

## 실행
```bash
./04_development/db/setup.sh
```
- PostgreSQL을 켜고, DB `basetemplate`, 계정 `basetemplate`, 테이블 8개, 기초 데이터(시스템 설정 코드 포함), 개발용 관리자 계정을 만듭니다.
  - 테이블: `user_mst`, `role_mst`, `user_grp`, `menu_mst`, `menu_dtl`, `menu_user_role`, `cd_mst`, `cd_dtl` (`03_design/data-model.md`)
- 예전 구조의 테이블(`users`, `common_code`, `code_group`, `code_detail`)이 있으면 지웁니다(D-017).
- **예전 구조의 `user_mst`(`role_cd` 컬럼)가 있으면 `grp_cd`로 옮깁니다** (`03_migrate_user_grp.sql`, D-023).
  `role_cd`가 `ADMIN`인 사용자는 `ADMIN_GRP`(관리자 그룹), 그 밖은 `DEFAULT`(기본 그룹)로 옮기고 `role_cd` 컬럼은 지웁니다.
  한 트랜잭션으로 실행하므로 중간에 실패하면 예전 구조 그대로 남습니다. 옮기면 `NOTICE: user_mst.role_cd → grp_cd 이전 완료: ...`가 출력됩니다.
- **이메일 로그인 구조의 `user_mst`(`login_id` 컬럼 없음)면 아이디 로그인 구조로 옮깁니다** (`04_migrate_login_id.sql`, D-032, data-model.md "기존 사용자 이전").
  - `login_id`: 이메일 @ 앞부분을 소문자로 바꾸고 영문·숫자만 남긴 값(예: `admin@example.com` → `admin`).
    규칙(`^[a-z][a-z0-9]{3,19}$`)에 맞지 않거나 겹치면 `user` + 사용자 번호(예: `user12`).
    겹칠 때는 사용자 번호가 작은(먼저 가입한) 사용자가 그 아이디를 갖습니다. 규칙에 맞지 않는 사용자의 `user`+번호를 먼저 정한 뒤 사용자 번호 순으로 정하고,
    그래도 정할 수 없으면 오류를 내고 전부 되돌립니다.
  - `login_fail_cnt` 0, `lock_yn` false, `pwd_chg_dt` 이전 시점(now()).
  - `email`은 NULL 허용으로 바꾸고, UNIQUE 를 대소문자 무시 UNIQUE(`user_mst_email_lower_key`, `lower(email)`)로 바꿉니다.
  - 한 트랜잭션으로 실행합니다. 옮기면 `NOTICE: user_mst 로그인 아이디 이전 완료: 이메일에서 만든 아이디 N명, user+번호 M명`이 출력됩니다.
  - `cd_dtl.cd_val`(코드값)은 `01_schema.sql`이 없을 때만 넣습니다.
- 여러 번 실행해도 안전합니다. 이미 있는 테이블과 데이터는 건너뜁니다.
- 접속 정보: `postgresql://basetemplate:local_dev_only@localhost:5432/basetemplate`
  - 비밀번호는 로컬 VM 전용입니다. 바꾸려면 `DB_PASSWORD=... ./setup.sh`로 실행합니다.

## 파일
| 파일 | 내용 |
|---|---|
| `01_schema.sql` | 예전 테이블 삭제, 테이블 생성 (`03_design/data-model.md` 기준), 이메일 대소문자 무시 UNIQUE 인덱스, `cd_dtl.cd_val` 추가(없을 때) |
| `02_seed.sql` | 권한 기초 데이터(D-026, 정렬순서 D-029), 코드 샘플 데이터(D-020: `cd_mst` 4건, `cd_dtl` 18건), 시스템 설정 코드(D-032: `SYS_CONFIG` 1건, 상세 2건) |
| `03_migrate_user_grp.sql` | 예전 `user_mst.role_cd` → `grp_cd` 이전. `role_cd` 컬럼이 없으면 아무것도 하지 않음 |
| `04_migrate_login_id.sql` | 이메일 로그인 구조의 `user_mst` → 아이디 로그인 구조 이전. `login_id` 컬럼이 있으면 아무것도 하지 않음 |
| `setup.sh` | 위 네 파일을 차례로 실행하고 개발용 관리자 계정을 `user_mst`에 만드는 스크립트 |
| `reset.sh` | 테이블을 모두 지우고 처음부터 다시 만드는 스크립트 (로컬 개발 전용) |
| `unlock-user.sh <아이디>` | 로그인 실패로 잠긴 계정을 DB 에서 직접 풀고 실패 횟수를 0 으로 (tech-design.md 3장. 관리자 계정이 모두 잠겼을 때) |

## 권한 기초 데이터 (`02_seed.sql`)
| 테이블 | 데이터 |
|---|---|
| `role_mst` | `ADMIN` 관리자 (레벨 9, 정렬 1), `USER` 일반 (레벨 1, 정렬 2) |
| `user_grp` | `ADMIN_GRP` 관리자 그룹 (롤 ADMIN, 정렬 1), `DEFAULT` 기본 그룹 (롤 USER, 정렬 2) |
| `menu_mst` | `SYS` 시스템 관리 (정렬 1), `BASE` 기준정보 (정렬 2) |
| `menu_dtl` | SYS: `USER` 사용자 관리 `/users`, `GRP` 그룹 관리 `/groups`, `ROLE` 롤 관리 `/roles`, `MENU` 메뉴 관리 `/menus` / BASE: `CODE` 코드 관리 `/codes` |
| `menu_user_role` | `DEFAULT` 그룹: 코드 관리 조회·저장 |

`ADMIN_GRP`는 최고 레벨 롤이라 `menu_user_role` 행이 없어도 모든 화면을 씁니다(R-026).

## 시스템 설정 코드 (`02_seed.sql`, D-032)
| cd_mst | cd_dtl | cd_val | 뜻 |
|---|---|---|---|
| `SYS_CONFIG` 시스템 설정 (정렬 5) | `LOGIN_FAIL_LIMIT` 로그인 실패 허용 횟수 (정렬 1) | `5` | 연속 실패가 이 횟수에 이르면 잠금 |
| | `PWD_CHG_CYCLE` 비밀번호 변경 주기(개월) (정렬 2) | `12` | 마지막 변경 후 이 개월 수가 지나면 안내 |

웹 서버는 요청마다 이 값을 읽습니다. 값이 없거나 1 이상의 정수가 아니면(행 삭제·미사용, `SYS_CONFIG` 코드 미사용 포함) 기본값(5회, 12개월)을 씁니다(D-034).

## 잠금 풀기 (`unlock-user.sh`)
```bash
./04_development/db/unlock-user.sh admin
```
- 아이디는 로그인과 같이 앞뒤 공백을 없애고 소문자로 바꿔 찾습니다. 잠금을 풀고(`lock_yn` false) 실패 횟수를 0 으로 하며, 관리자가 화면에서 풀 때와 같이 수정일시(`upd_dt`)도 지금으로 기록합니다.
- 사용자가 없으면 종료 코드 1, 인자가 없으면 2 입니다.

## 주의
- 클라우드 세션은 끝나면 VM이 사라지므로 DB 데이터도 사라집니다. 새 세션에서는 `setup.sh`를 다시 실행합니다.
- `setup.sh`는 개발용 관리자(아이디 `admin`, 이메일 `admin@example.com`, 이름 홍길동, 그룹 `ADMIN_GRP`)를 만듭니다. 비밀번호는 환경변수 `ADMIN_PASSWORD`이고, 없으면 `admin1234`입니다(로컬 개발 전용).
  아이디 `admin`이 이미 있으면 건너뜁니다(이메일 구조에서 옮긴 DB 에서는 `admin@example.com` 사용자가 `admin`이 됩니다). 이메일 `admin@example.com`을 다른 사용자가 쓰고 있으면 만들지 않고 알립니다.
- `setup.sh`는 이미 있는 데이터를 덮어쓰지 않습니다. 다만 기초·샘플 데이터 행을 지웠다면 다시 넣습니다(`ON CONFLICT DO NOTHING`). 테스트로 바꾼 데이터를 처음 상태로 되돌리려면 `reset.sh`를 실행합니다.
- `reset.sh`는 예전 구조의 DB에서도 동작합니다. 예전·새 테이블을 모두 지운 뒤 `setup.sh`로 처음부터 만드므로, 결과는 처음 만든 DB와 같습니다.
- `setup.sh`로 옮긴 DB는 새 컬럼이 맨 끝에 붙습니다: `user_mst.grp_cd`(T-007 이전), `user_mst.login_id`·`login_fail_cnt`·`lock_yn`·`pwd_chg_dt`, `cd_dtl.cd_val`(T-011 이전).
  처음 만든 DB와 컬럼 순서만 다르고 타입·NULL·기본값·제약·인덱스 이름은 같습니다.
