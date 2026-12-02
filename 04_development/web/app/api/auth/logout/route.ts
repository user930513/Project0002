import { NextResponse } from "next/server";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/server/session";

/** POST /api/auth/logout 로그아웃: 쿠키를 지운다 */
export async function POST() {
  const res = NextResponse.json({ message: "로그아웃했습니다." });
  res.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions, maxAge: 0 });
  return res;
}
