/**
 * 필수 환경변수 (03_design/tech-design.md 2장).
 * 값이 없으면 임의의 기본값으로 돌지 않고 바로 오류를 낸다.
 */

export const REQUIRED_ENV = ["DATABASE_URL", "SESSION_SECRET"] as const;
export type RequiredEnvName = (typeof REQUIRED_ENV)[number];

export function missingEnvMessage(names: string[]): string {
  return (
    `필수 환경변수가 없습니다: ${names.join(", ")}. ` +
    "04_development/web/.env.example 을 복사해 .env.local 을 만들고 값을 채운 뒤 다시 실행하세요."
  );
}

/** 환경변수를 읽는다. 없거나 빈 값이면 오류를 던진다. */
export function requireEnv(name: RequiredEnvName): string {
  const v = process.env[name];
  if (!v || v.trim() === "") throw new Error(missingEnvMessage([name]));
  return v;
}
