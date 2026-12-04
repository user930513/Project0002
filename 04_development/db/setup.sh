#!/usr/bin/env bash
# 클라우드 세션 VM에 설치된 PostgreSQL 16을 켜고, DB·계정·테이블·기초 데이터·개발용 관리자 계정을 만든다.
#   01_schema.sql          테이블 생성 (예전 테이블 users, common_code, code_group, code_detail 이 있으면 지움)
#   02_seed.sql            권한 기초 데이터(롤·그룹·메뉴·화면 권한)와 코드 샘플 데이터
#   03_migrate_user_grp.sql 예전 구조의 user_mst(role_cd)가 있으면 grp_cd 로 옮김 (ADMIN → ADMIN_GRP, 그 밖 → DEFAULT)
#   04_migrate_login_id.sql 이메일 로그인 구조의 user_mst 를 아이디 로그인 구조로 옮김 (login_id 등 새 컬럼, 이메일 선택)
# 여러 번 실행해도 안전하다. 로컬 개발 전용.
set -euo pipefail
cd "$(dirname "$0")"

DB_NAME="${DB_NAME:-basetemplate}"
DB_USER="${DB_USER:-basetemplate}"
DB_PASSWORD="${DB_PASSWORD:-local_dev_only}"   # 로컬 VM 전용. 운영 환경에서는 반드시 바꿀 것

service postgresql start >/dev/null

psql_admin() { su postgres -c "psql -v ON_ERROR_STOP=1 -qAt $*"; }

if [ -z "$(psql_admin "-c \"SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'\"")" ]; then
  psql_admin "-c \"CREATE ROLE ${DB_USER} LOGIN PASSWORD '${DB_PASSWORD}'\""
fi
if [ -z "$(psql_admin "-c \"SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'\"")" ]; then
  psql_admin "-c \"CREATE DATABASE ${DB_NAME} OWNER ${DB_USER} ENCODING 'UTF8' TEMPLATE template0\""
fi

export PGPASSWORD="${DB_PASSWORD}"
for f in 01_schema.sql 02_seed.sql 03_migrate_user_grp.sql 04_migrate_login_id.sql; do
  psql -h localhost -U "${DB_USER}" -d "${DB_NAME}" -v ON_ERROR_STOP=1 -q -f "$f"
done

# 개발용 관리자 계정 (03_design/tech-design.md 3장). 아이디 admin, 관리자 그룹 ADMIN_GRP(최고 레벨 롤). 이미 있으면 건너뛴다.
# 비밀번호는 환경변수 ADMIN_PASSWORD (기본값 admin1234, 로컬 개발 전용)
ADMIN_LOGIN_ID="admin"
ADMIN_EMAIL="admin@example.com"
ADMIN_NAME="홍길동"
if [ -n "$(psql -h localhost -U "${DB_USER}" -d "${DB_NAME}" -qAt -c "SELECT 1 FROM user_mst WHERE login_id = '${ADMIN_LOGIN_ID}'")" ]; then
  echo "관리자 계정 ${ADMIN_LOGIN_ID}: 이미 있어 건너뜀"
else
  command -v node >/dev/null || { echo "관리자 비밀번호 해시에 Node.js 가 필요합니다." >&2; exit 1; }
  # 해시 형식은 web/lib/server/password.ts 와 같다: scrypt$N$r$p$솔트(base64)$해시(base64)
  # 비밀번호는 명령줄 인자가 아니라 환경변수로 넘긴다
  ADMIN_HASH="$(ADMIN_PASSWORD="${ADMIN_PASSWORD:-admin1234}" node -e '
    const { randomBytes, scryptSync } = require("node:crypto");
    const salt = randomBytes(16);
    const key = scryptSync(process.env.ADMIN_PASSWORD, salt, 64, { N: 16384, r: 8, p: 1 });
    console.log(["scrypt", 16384, 8, 1, salt.toString("base64"), key.toString("base64")].join("$"));
  ')"
  # 같은 이메일의 다른 사용자가 이미 있으면(대소문자 무시) 넣지 않고 알린다
  CREATED="$(psql -h localhost -U "${DB_USER}" -d "${DB_NAME}" -v ON_ERROR_STOP=1 -qAt \
    -v login_id="${ADMIN_LOGIN_ID}" -v email="${ADMIN_EMAIL}" -v name="${ADMIN_NAME}" -v hash="${ADMIN_HASH}" <<'SQL'
INSERT INTO user_mst (login_id, email, pwd_hash, user_nm, grp_cd)
VALUES (:'login_id', :'email', :'hash', :'name', 'ADMIN_GRP')
ON CONFLICT DO NOTHING
RETURNING user_id;
SQL
)"
  if [ -n "${CREATED}" ]; then
    echo "관리자 계정 ${ADMIN_LOGIN_ID}: 만듦"
  else
    echo "관리자 계정 ${ADMIN_LOGIN_ID}: 이메일 ${ADMIN_EMAIL} 을 다른 사용자가 쓰고 있어 만들지 않음" >&2
  fi
fi

echo "DB 준비 완료: postgresql://${DB_USER}:****@localhost:5432/${DB_NAME}"
