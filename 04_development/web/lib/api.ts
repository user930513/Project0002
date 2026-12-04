"use client";

/** 화면에서 API 를 부르는 도우미. 오류 응답 형식 { message, errors } (tech-design.md 5장) */

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public errors: unknown[] = [],
  ) {
    super(message);
  }
}

/** 401 을 받았을 때 할 일. 공통 레이아웃(AppShell)이 /login 으로 보내는 함수를 등록한다 */
let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

/**
 * 403(권한 없음)을 받았을 때 할 일. 공통 레이아웃(AppShell)이 메뉴·권한을 DB 에서 다시 읽는 함수를 등록한다.
 * 권한이 바뀐 뒤 화면에 남아 있던 버튼·메뉴를 바로 맞추기 위한 것 (권한 판단 자체는 서버가 한다)
 */
let forbiddenHandler: (() => void) | null = null;
export function setForbiddenHandler(fn: (() => void) | null) {
  forbiddenHandler = fn;
}

export const NETWORK_ERROR_MESSAGE = "서버에 연결하지 못했습니다. 잠시 후 다시 시도하세요.";

interface Options {
  method?: "GET" | "POST";
  body?: unknown;
  /**
   * 401(로그인 안 됨·만료)이면 등록된 처리(/login 으로 이동)를 한다. 기본 true.
   * 로그인 API 처럼 401 을 화면에서 직접 처리할 때는 false.
   */
  redirectOn401?: boolean;
}

export async function apiRequest<T>(path: string, opts: Options = {}): Promise<T> {
  const { method = "GET", body, redirectOn401 = true } = opts;
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, NETWORK_ERROR_MESSAGE);
  }
  const data: unknown = await res.json().catch(() => null);
  if (res.ok) return data as T;

  const err = (data ?? {}) as { message?: string; errors?: unknown[] };
  if (res.status === 401 && redirectOn401) unauthorizedHandler?.();
  if (res.status === 403) forbiddenHandler?.();
  throw new ApiError(res.status, err.message ?? NETWORK_ERROR_MESSAGE, err.errors ?? []);
}

/** 폼 API 오류의 errors: [{ field, message }] 를 { field: message } 로 바꾼다 */
export function fieldErrors(e: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (e instanceof ApiError) {
    for (const item of e.errors) {
      const it = item as { field?: unknown; message?: unknown };
      if (typeof it.field === "string" && typeof it.message === "string" && !out[it.field]) {
        out[it.field] = it.message;
      }
    }
  }
  return out;
}
