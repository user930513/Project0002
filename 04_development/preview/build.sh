#!/usr/bin/env bash
# 목업(04_development/mockup)을 한 장짜리 HTML로 묶어
# Claude 앱(모바일 포함)의 아티팩트로 볼 수 있게 만든다.
# 결과: 04_development/preview/out/basic-template-mockup.html
set -euo pipefail
cd "$(dirname "$0")"
MOCKUP_DIR=../mockup   # 목업 전용 폴더 (T-004)

[ -d "${MOCKUP_DIR}/node_modules" ] || (cd "${MOCKUP_DIR}" && npm ci --no-audit --no-fund)
ln -sfn "${MOCKUP_DIR}/node_modules" node_modules
npx -y esbuild@0.24.0 entry.tsx --bundle --minify-whitespace --minify-syntax --format=iife --jsx=automatic \
  --loader:.module.css=local-css --outfile=dist/app.js \
  --alias:next/navigation=./shims/router --alias:next/link=./shims/link --alias:@="${MOCKUP_DIR}" \
  --define:process.env.NODE_ENV='"production"' --tsconfig-raw='{"compilerOptions":{"jsx":"react-jsx"}}'
mkdir -p out && python3 make.py ./
