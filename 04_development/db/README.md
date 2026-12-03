# db

클라우드 세션 VM에 설치된 PostgreSQL 16에 기본 템플릿 DB를 만듭니다. (로컬 개발 전용)

## 실행
```bash
./04_development/db/setup.sh
```
- PostgreSQL을 켜고, DB `basetemplate`, 계정 `basetemplate`, 테이블 3개(`user_mst`, `cd_mst`, `cd_dtl`), 샘플 데이터, 개발용 관리자 계정을 만듭니다.
- 예전 구조의 테이블(`users`, `common_code`, `code_group`, `code_detail`)이 있으면 지웁니다(D-017). 개발용 DB라 예전 데이터는 보존하지 않습니다.
- 여러 번 실행해도 안전합니다. 이미 있는 테이블과 데이터는 건너뜁니다.
- 접속 정보: `postgresql://basetemplate:local_dev_only@localhost:5432/basetemplate`
  - 비밀번호는 로컬 VM 전용입니다. 바꾸려면 `DB_PASSWORD=... ./setup.sh`로 실행합니다.

## 파일
| 파일 | 내용 |
|---|---|
| `01_schema.sql` | 예전 테이블 삭제, 새 테이블 생성 (`03_design/data-model.md` 기준) |
| `02_seed.sql` | 샘플 데이터 (D-020: 코드 `cd_mst` 4건, 상세코드 `cd_dtl` 18건) |
| `setup.sh` | 위 두 파일을 실행하고 개발용 관리자 계정을 `user_mst`에 만드는 스크립트 |
| `reset.sh` | 데이터를 모두 지우고 초기 상태(샘플 데이터 + 개발용 관리자)로 되돌리는 스크립트 (로컬 개발 전용) |

## 주의
- 클라우드 세션은 끝나면 VM이 사라지므로 DB 데이터도 사라집니다. 새 세션에서는 `setup.sh`를 다시 실행합니다.
- `setup.sh`는 개발용 관리자 `admin@example.com`(이름 홍길동, 권한 `ADMIN`)을 만듭니다. 비밀번호는 환경변수 `ADMIN_PASSWORD`이고, 없으면 `admin1234`입니다(로컬 개발 전용). 이미 있으면 건너뜁니다.
- `setup.sh`는 이미 있는 데이터를 덮어쓰지 않습니다. 테스트로 바꾼 데이터를 처음 상태로 되돌리려면 `reset.sh`를 실행합니다.
- `reset.sh`는 예전 테이블만 있는 DB에서도 동작합니다. 먼저 `setup.sh`로 새 테이블을 만든 뒤(이때 예전 테이블이 지워짐) 새 테이블을 비우고 다시 채웁니다.
