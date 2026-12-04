#!/usr/bin/env bash
# 로그인 실패로 잠긴 계정을 DB 에서 직접 풀고 실패 횟수를 0 으로 되돌린다 (tech-design.md 3장, R-028).
# 관리자 계정이 모두 잠겨 화면에서 잠금을 풀 수 없을 때 쓴다. 로컬 개발 전용.
#   사용법: ./unlock-user.sh <아이디>
# 화면에서 관리자가 잠금을 풀 때와 같이 수정일시(upd_dt)도 지금으로 기록한다 (D-034).
set -euo pipefail
cd "$(dirname "$0")"

if [ $# -ne 1 ] || [ -z "$1" ]; then
  echo "사용법: $0 <아이디>" >&2
  exit 2
fi
DB_NAME="${DB_NAME:-basetemplate}"; DB_USER="${DB_USER:-basetemplate}"; DB_PASSWORD="${DB_PASSWORD:-local_dev_only}"

# 아이디는 로그인과 같이 앞뒤 공백을 없애고 소문자로 바꿔 찾는다. SQL 에는 변수로 넘긴다
LOGIN_ID="$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
RESULT="$(PGPASSWORD="${DB_PASSWORD}" psql -h localhost -U "${DB_USER}" -d "${DB_NAME}" -v ON_ERROR_STOP=1 -qAt \
  -v login_id="${LOGIN_ID}" <<'SQL'
UPDATE user_mst SET lock_yn = false, login_fail_cnt = 0, upd_dt = now()
WHERE login_id = :'login_id'
RETURNING login_id;
SQL
)"
if [ -z "${RESULT}" ]; then
  echo "아이디 ${LOGIN_ID}: 사용자가 없습니다." >&2
  exit 1
fi
echo "아이디 ${LOGIN_ID}: 잠금을 풀고 실패 횟수를 0 으로 했습니다."
