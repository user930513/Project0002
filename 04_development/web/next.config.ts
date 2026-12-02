import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_SERVER } from "next/constants";
import { REQUIRED_ENV, missingEnvMessage } from "./lib/server/env";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
};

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
