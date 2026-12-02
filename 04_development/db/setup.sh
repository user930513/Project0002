#!/usr/bin/env bash
# 클라우드 세션 VM에 설치된 PostgreSQL 16을 켜고, DB·계정·테이블·샘플 데이터를 만든다.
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
for f in 01_schema.sql 02_seed.sql; do
  psql -h localhost -U "${DB_USER}" -d "${DB_NAME}" -v ON_ERROR_STOP=1 -q -f "$f"
done

echo "DB 준비 완료: postgresql://${DB_USER}:****@localhost:5432/${DB_NAME}"
