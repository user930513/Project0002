import { NextResponse, type NextRequest } from "next/server";
import { getPool } from "./db";
import { SESSION_COOKIE, readSessionValue, type SessionUser } from "./session";

/** 오류 응답 형식: { message, errors } (03_design/tech-design.md 5장) */
export function errorJson(status: number, message: string, errors: unknown[] = []) {
  return NextResponse.json({ message, errors }, { status });
}

export const UNAUTHORIZED_MESSAGE = "로그인이 필요합니다.";
export const FORBIDDEN_MESSAGE = "관리자만 사용할 수 있습니다.";
export const BAD_REQUEST_MESSAGE = "요청 형식이 올바르지 않습니다.";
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

/**
 * 로그인 확인 후 handler 를 실행한다. 로그인하지 않았으면 401.
 * 처리하지 못한 오류는 500 으로 바꾸고 서버 로그에 남긴다.
 */
export function withUser<C>(
  handler: (request: NextRequest, user: SessionUser, ctx: C) => Promise<Response>,
) {
  return async (request: NextRequest, ctx: C): Promise<Response> => {
    const user = getSessionUser(request);
    if (!user) return errorJson(401, UNAUTHORIZED_MESSAGE);
    try {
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

/**
 * 관리자 전용 API (tech-design.md 5장: /api/users/**).
 * 로그인하지 않았으면 401. 쿠키의 권한이 아니라 매번 DB(user_mst.role_cd)에서 권한을 확인하고,
 * 관리자가 아니면 403. 그래서 관리자에서 일반으로 바뀐 사용자는 로그인 유지 중이어도 바로 막힌다.
 * 쿠키는 맞지만 사용자가 지워졌으면 401.
 */
export function withAdmin<C>(
  handler: (request: NextRequest, user: SessionUser, ctx: C) => Promise<Response>,
) {
  return withUser<C>(async (request, user, ctx) => {
    const { rows } = await getPool().query<{ role_cd: string }>(
      "SELECT role_cd FROM user_mst WHERE user_id = $1",
      [user.userId],
    );
    if (!rows[0]) return errorJson(401, UNAUTHORIZED_MESSAGE);
    if (rows[0].role_cd !== "ADMIN") return errorJson(403, FORBIDDEN_MESSAGE);
    return handler(request, user, ctx);
  });
}
