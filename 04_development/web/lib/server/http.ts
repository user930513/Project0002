import { NextResponse, type NextRequest } from "next/server";
import { getPool } from "./db";
import { SESSION_COOKIE, readSessionValue, sessionCookieOptions, type SessionUser } from "./session";

/** 오류 응답 형식: { message, errors } (03_design/tech-design.md 5장) */
export function errorJson(status: number, message: string, errors: unknown[] = []) {
  return NextResponse.json({ message, errors }, { status });
}

export const UNAUTHORIZED_MESSAGE = "로그인이 필요합니다.";
export const BAD_REQUEST_MESSAGE = "요청 형식이 올바르지 않습니다.";
/** 검색 조건 콤보의 목록 밖 값 (R-031) */
export const SEARCH_VALUE_INVALID = "검색 조건 값이 목록에 없습니다. 다시 조회하세요.";
export const SERVER_ERROR_MESSAGE = "서버 오류가 발생했습니다. 잠시 후 다시 시도하세요.";

/** 로그인한 사용자. 로그인하지 않았으면 null */
export function getSessionUser(request: NextRequest): SessionUser | null {
  return readSessionValue(request.cookies.get(SESSION_COOKIE)?.value);
}

/** JSON 본문을 객체로 읽는다. 객체가 아니면 null */
export async function readJsonObject(request: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return typeof body === "object" && body !== null && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** 401 응답. 쿠키도 지워 로그아웃시킨다 */
function unauthorizedAndLogout() {
  const res = errorJson(401, UNAUTHORIZED_MESSAGE);
  res.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions, maxAge: 0 });
  return res;
}

/**
 * 로그인 확인 후 handler 를 실행한다. 로그인하지 않았으면 401.
 * 쿠키가 맞아도 요청마다 DB 에서 사용자를 확인해, 사용자가 지워졌거나 (다른 사람의 로그인 실패로) 잠겼으면
 * 401 과 함께 쿠키를 지워 로그아웃시킨다 (tech-design.md 3장 "잠금 상태와 로그인 유지").
 * 처리하지 못한 오류는 500 으로 바꾸고 서버 로그에 남긴다.
 */
export function withUser<C>(
  handler: (request: NextRequest, user: SessionUser, ctx: C) => Promise<Response>,
) {
  return async (request: NextRequest, ctx: C): Promise<Response> => {
    const user = getSessionUser(request);
    if (!user) return errorJson(401, UNAUTHORIZED_MESSAGE);
    try {
      const { rows } = await getPool().query<{ lock_yn: boolean }>(
        "SELECT lock_yn FROM user_mst WHERE user_id = $1",
        [user.userId],
      );
      if (!rows[0] || rows[0].lock_yn) return unauthorizedAndLogout();
      return await handler(request, user, ctx);
    } catch (e) {
      console.error(e);
      return errorJson(500, SERVER_ERROR_MESSAGE);
    }
  };
}

/** 로그인 확인 없이 실행한다(로그인 관련 API). 처리하지 못한 오류는 500 */
export function withErrors<C>(handler: (request: NextRequest, ctx: C) => Promise<Response>) {
  return async (request: NextRequest, ctx: C): Promise<Response> => {
    try {
      return await handler(request, ctx);
    } catch (e) {
      console.error(e);
      return errorJson(500, SERVER_ERROR_MESSAGE);
    }
  };
}
