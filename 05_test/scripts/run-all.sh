#!/usr/bin/env bash
# T-008 전체 실행: 서버(http://localhost:3307)가 떠 있어야 함. 각 스크립트가 시작 시 reset.sh 실행
cd "$(dirname "$0")"
date '+%Y-%m-%d %H:%M:%S %Z'
mkdir -p results
for t in db api ui1 ui2; do node $t.test.js > results/$t.log 2>&1; tail -1 results/$t.log; done
../../04_development/db/reset.sh > /dev/null
date '+%Y-%m-%d %H:%M:%S %Z'
