import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_SERVER } from "next/constants";
import { REQUIRED_ENV, missingEnvMessage } from "./lib/server/env";

/**
 * T-005 (D-021): cacheComponents / partialPrefetching 을 끈다 (승인된 2차 목업과 같은 설정).
 * 켜져 있으면 다녀간 화면이 숨겨진 채 남아 있다가 다시 보일 때 AG Grid 가 처음 렌더링 때의 데이터로
 * 다시 만들어져, grid 가 DB 와 다르게 보이는 문제가 있었다(변경 전 web 에서 재현: 다녀온 뒤 grid 가 빈 상태).
 * 끄면 화면을 옮길 때마다 화면이 새로 그려지고, 화면은 들어올 때마다 DB 에서 다시 조회한다.
 */
const nextConfig: NextConfig = {};

/**
 * 서버(npm run dev / npm run start)를 띄울 때 필수 환경변수가 없으면 시작하지 않는다.
 * SESSION_SECRET 이 없으면 임의의 기본값으로 돌지 않고 여기서 멈춘다.
 */
export default function config(phase: string): NextConfig {
  if (phase === PHASE_DEVELOPMENT_SERVER || phase === PHASE_PRODUCTION_SERVER) {
    const missing = REQUIRED_ENV.filter((name) => !process.env[name] || process.env[name]!.trim() === "");
    if (missing.length > 0) {
      console.error(`\n[설정 오류] ${missingEnvMessage(missing)}\n`);
      process.exit(1);
    }
  }
  return nextConfig;
}
