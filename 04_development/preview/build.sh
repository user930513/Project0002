#!/usr/bin/env bash
# 목업(web)을 한 장짜리 HTML로 묶어 Claude 앱(모바일 포함)의 아티팩트로 볼 수 있게 만든다.
# 결과: 04_development/preview/out/basic-template-mockup.html
set -euo pipefail
cd "$(dirname "$0")"
[ -d ../web/node_modules ] || (cd ../web && npm ci --no-audit --no-fund)
ln -sfn ../web/node_modules node_modules
npx -y esbuild@0.24.0 entry.tsx --bundle --minify-whitespace --minify-syntax --format=iife --jsx=automatic \
  --loader:.module.css=local-css --outfile=dist/app.js \
  --alias:next/navigation=./shims/router --alias:next/link=./shims/link --alias:@=../web \
  --define:process.env.NODE_ENV='"production"' --tsconfig-raw='{"compilerOptions":{"jsx":"react-jsx"}}'
mkdir -p out && python3 make.py ./
