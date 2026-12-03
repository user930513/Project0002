# db

클라우드 세션 VM에 설치된 PostgreSQL 16에 기본 템플릿 DB를 만듭니다. (로컬 개발 전용)

## 실행
```bash
./04_development/db/setup.sh
```
- PostgreSQL을 켜고, DB `basetemplate`, 계정 `basetemplate`, 테이블 8개, 기초 데이터, 개발용 관리자 계정을 만듭니다.
  - 테이블: `user_mst`, `role_mst`, `user_grp`, `menu_mst`, `menu_dtl`, `menu_user_role`, `cd_mst`, `cd_dtl` (`03_design/data-model.md`)
- 예전 구조의 테이블(`users`, `common_code`, `code_group`, `code_detail`)이 있으면 지웁니다(D-017).
- **예전 구조의 `user_mst`(`role_cd` 컬럼)가 있으면 `grp_cd`로 옮깁니다** (`03_migrate_user_grp.sql`, D-023).
  `role_cd`가 `ADMIN`인 사용자는 `ADMIN_GRP`(관리자 그룹), 그 밖은 `DEFAULT`(기본 그룹)로 옮기고 `role_cd` 컬럼은 지웁니다.
  한 트랜잭션으로 실행하므로 중간에 실패하면 예전 구조 그대로 남습니다. 옮기면 `NOTICE: user_mst.role_cd → grp_cd 이전 완료: ...`가 출력됩니다.
- 여러 번 실행해도 안전합니다. 이미 있는 테이블과 데이터는 건너뜁니다.
- 접속 정보: `postgresql://basetemplate:local_dev_only@localhost:5432/basetemplate`
  - 비밀번호는 로컬 VM 전용입니다. 바꾸려면 `DB_PASSWORD=... ./setup.sh`로 실행합니다.

## 파일
| 파일 | 내용 |
|---|---|
| `01_schema.sql` | 예전 테이블 삭제, 테이블 생성 (`03_design/data-model.md` 기준) |
| `02_seed.sql` | 권한 기초 데이터(D-026, 정렬순서 D-029)와 코드 샘플 데이터(D-020: `cd_mst` 4건, `cd_dtl` 18건) |
| `03_migrate_user_grp.sql` | 예전 `user_mst.role_cd` → `grp_cd` 이전. `role_cd` 컬럼이 없으면 아무것도 하지 않음 |
| `setup.sh` | 위 세 파일을 차례로 실행하고 개발용 관리자 계정을 `user_mst`에 만드는 스크립트 |
| `reset.sh` | 테이블을 모두 지우고 처음부터 다시 만드는 스크립트 (로컬 개발 전용) |

## 권한 기초 데이터 (`02_seed.sql`)
| 테이블 | 데이터 |
|---|---|
| `role_mst` | `ADMIN` 관리자 (레벨 9, 정렬 1), `USER` 일반 (레벨 1, 정렬 2) |
| `user_grp` | `ADMIN_GRP` 관리자 그룹 (롤 ADMIN, 정렬 1), `DEFAULT` 기본 그룹 (롤 USER, 정렬 2) |
| `menu_mst` | `SYS` 시스템 관리 (정렬 1), `BASE` 기준정보 (정렬 2) |
| `menu_dtl` | SYS: `USER` 사용자 관리 `/users`, `GRP` 그룹 관리 `/groups`, `ROLE` 롤 관리 `/roles`, `MENU` 메뉴 관리 `/menus` / BASE: `CODE` 코드 관리 `/codes` |
| `menu_user_role` | `DEFAULT` 그룹: 코드 관리 조회·저장 |

`ADMIN_GRP`는 최고 레벨 롤이라 `menu_user_role` 행이 없어도 모든 화면을 씁니다(R-026).

## 주의
- 클라우드 세션은 끝나면 VM이 사라지므로 DB 데이터도 사라집니다. 새 세션에서는 `setup.sh`를 다시 실행합니다.
- `setup.sh`는 개발용 관리자 `admin@example.com`(이름 홍길동, 그룹 `ADMIN_GRP`)을 만듭니다. 비밀번호는 환경변수 `ADMIN_PASSWORD`이고, 없으면 `admin1234`입니다(로컬 개발 전용). 이미 있으면 건너뜁니다.
- `setup.sh`는 이미 있는 데이터를 덮어쓰지 않습니다. 다만 기초·샘플 데이터 행을 지웠다면 다시 넣습니다(`ON CONFLICT DO NOTHING`). 테스트로 바꾼 데이터를 처음 상태로 되돌리려면 `reset.sh`를 실행합니다.
- `reset.sh`는 예전 구조의 DB에서도 동작합니다. 예전·새 테이블을 모두 지운 뒤 `setup.sh`로 처음부터 만드므로, 결과는 처음 만든 DB와 같습니다.
- `setup.sh`로 옮긴 DB는 `user_mst.grp_cd` 컬럼이 맨 끝에 붙습니다(처음 만든 DB에서는 `user_nm` 다음). 컬럼 순서만 다르고 제약은 같습니다.
