import { createHmac, timingSafeEqual } from "node:crypto";
import { requireEnv } from "./env";

/**
 * 로그인 유지용 서명 쿠키 (03_design/tech-design.md 2장·3장).
 * 값: base64url(JSON 내용) + "." + base64url(HMAC-SHA256 서명). 키는 SESSION_SECRET.
 * httpOnly, sameSite=lax, 유효 8시간.
 */

export const SESSION_COOKIE = "bt_session";
export const SESSION_MAX_AGE_SEC = 8 * 60 * 60;

export type RoleCd = "ADMIN" | "USER";

/**
 * 쿠키에 담는 로그인 사용자 (user_mst 의 user_id, email, user_nm, role_cd).
 * role_cd 는 화면 표시용이다. 관리자 전용 API 는 쿠키의 권한을 믿지 않고 매번 DB 에서 확인한다(http.ts withAdmin).
 */
export interface SessionUser {
  userId: number;
  email: string;
  userNm: string;
  roleCd: RoleCd;
}

interface SessionPayload extends SessionUser {
  /** 만료 시각 (Unix 초) */
  exp: number;
}

function sign(data: string): string {
  return createHmac("sha256", requireEnv("SESSION_SECRET")).update(data).digest("base64url");
}

export function createSessionValue(user: SessionUser, nowSec = Math.floor(Date.now() / 1000)): string {
  const payload: SessionPayload = { ...user, exp: nowSec + SESSION_MAX_AGE_SEC };
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${data}.${sign(data)}`;
}

/** 서명과 만료를 확인한다. 맞지 않으면 null */
export function readSessionValue(value: string | undefined | null): SessionUser | null {
  if (!value) return null;
  const dot = value.indexOf(".");
  if (dot <= 0) return null;
  const data = value.slice(0, dot);
  const given = Buffer.from(value.slice(dot + 1), "base64url");
  const expected = Buffer.from(sign(data), "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const p = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as Partial<SessionPayload>;
    if (typeof p.exp !== "number" || p.exp <= Math.floor(Date.now() / 1000)) return null;
    if (typeof p.userId !== "number" || typeof p.email !== "string" || typeof p.userNm !== "string") return null;
    if (p.roleCd !== "ADMIN" && p.roleCd !== "USER") return null;
    return { userId: p.userId, email: p.email, userNm: p.userNm, roleCd: p.roleCd };
  } catch {
    return null;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_MAX_AGE_SEC,
};
