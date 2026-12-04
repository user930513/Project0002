#!/usr/bin/env bash
# T-008/T-012 전체 실행: 서버(http://localhost:3307)가 떠 있어야 함. 각 스크립트가 시작 시 reset.sh 실행
# T-012: api2(TS-14~18 API), ui3(TS-14~18 화면), mig(TS-19 DB 이전, 끝에 reset.sh) 추가
cd "$(dirname "$0")"
date '+%Y-%m-%d %H:%M:%S %Z'
mkdir -p results
for t in db api api2 ui1 ui2 ui3 mig; do node $t.test.js > results/$t.log 2>&1; tail -1 results/$t.log; done
../../04_development/db/reset.sh > /dev/null
date '+%Y-%m-%d %H:%M:%S %Z'
