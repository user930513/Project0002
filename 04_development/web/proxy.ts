import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, readSessionValue } from "@/lib/server/session";

/**
 * 공통 레이아웃 화면(로그인 필요)은 로그인하지 않았으면 /login 으로 보낸다 (tech-design.md 3장).
 * API 는 각 Route Handler 가 401 을 돌려준다(lib/server/http.ts withUser).
 */
export function proxy(request: NextRequest) {
  if (readSessionValue(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  // "/" 는 /common-codes 로 보내므로 함께 막는다
  matcher: ["/", "/common-codes/:path*", "/code-groups/:path*", "/account/:path*"],
};
