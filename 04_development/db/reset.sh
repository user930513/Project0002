#!/usr/bin/env bash
# 개발용 DB 데이터를 모두 지우고 초기 상태(샘플 데이터 + 개발용 관리자)로 되돌린다. 로컬 개발 전용.
set -euo pipefail
cd "$(dirname "$0")"
DB_NAME="${DB_NAME:-basetemplate}"; DB_USER="${DB_USER:-basetemplate}"; DB_PASSWORD="${DB_PASSWORD:-local_dev_only}"
./setup.sh >/dev/null
PGPASSWORD="${DB_PASSWORD}" psql -h localhost -U "${DB_USER}" -d "${DB_NAME}" -v ON_ERROR_STOP=1 -q \
  -c "TRUNCATE code_detail, code_group, common_code, users RESTART IDENTITY"
./setup.sh
