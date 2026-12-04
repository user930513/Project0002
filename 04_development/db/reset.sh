#!/usr/bin/env bash
# 개발용 DB 의 테이블을 모두 지우고 처음부터 새로 만든다(기초 데이터 + 샘플 데이터 + 개발용 관리자). 로컬 개발 전용.
# 예전 구조의 테이블(users 등, role_cd 가 있는 user_mst)도 지우므로, 어떤 상태의 DB 에서도 처음 만든 DB 와 같아진다.
set -euo pipefail
cd "$(dirname "$0")"
DB_NAME="${DB_NAME:-basetemplate}"; DB_USER="${DB_USER:-basetemplate}"; DB_PASSWORD="${DB_PASSWORD:-local_dev_only}"
# 먼저 setup.sh 로 PostgreSQL·DB·계정을 준비한다
./setup.sh >/dev/null
PGPASSWORD="${DB_PASSWORD}" psql -h localhost -U "${DB_USER}" -d "${DB_NAME}" -v ON_ERROR_STOP=1 -q <<'SQL'
SET client_min_messages = warning;
DROP TABLE IF EXISTS menu_user_role, menu_dtl, menu_mst, user_mst, user_grp, role_mst, cd_dtl, cd_mst,
                     code_detail, code_group, common_code, users;
SQL
./setup.sh
