#!/usr/bin/env bash
# 승인된 목업(T-002 완료 시점, 커밋 728ae2b)을 한 장짜리 HTML로 묶어
# Claude 앱(모바일 포함)의 아티팩트로 볼 수 있게 만든다.
# 결과: 04_development/preview/out/basic-template-mockup.html
set -euo pipefail
cd "$(dirname "$0")"
MOCKUP_COMMIT="${MOCKUP_COMMIT:-728ae2b}"   # 승인된 목업 버전 (D-012, T-002)

# 목업 소스를 깃 기록에서 꺼낸다 (현재 web 은 DB 연결 버전이라 그대로 쓸 수 없음)
rm -rf mockup-src && mkdir -p mockup-src
git -C .. archive "${MOCKUP_COMMIT}" web | tar -x -C mockup-src --strip-components=1

[ -d ../web/node_modules ] || (cd ../web && npm ci --no-audit --no-fund)
ln -sfn ../web/node_modules node_modules
npx -y esbuild@0.24.0 entry.tsx --bundle --minify-whitespace --minify-syntax --format=iife --jsx=automatic \
  --loader:.module.css=local-css --outfile=dist/app.js \
  --alias:next/navigation=./shims/router --alias:next/link=./shims/link --alias:@=./mockup-src \
  --define:process.env.NODE_ENV='"production"' --tsconfig-raw='{"compilerOptions":{"jsx":"react-jsx"}}'
mkdir -p out && python3 make.py ./
