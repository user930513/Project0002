import { NextResponse, type NextRequest } from "next/server";
import { withTransaction } from "@/lib/server/db";
import { BAD_REQUEST_MESSAGE, errorJson, readJsonObject, withErrors } from "@/lib/server/http";
import { getDummyHash, verifyPassword } from "@/lib/server/password";
import { SESSION_COOKIE, createSessionValue, sessionCookieOptions } from "@/lib/server/session";
import { getLoginFailLimit } from "@/lib/server/sysConfig";
import { ACCOUNT_LOCKED_MESSAGE, LOGIN_FAILED_MESSAGE, isBlank } from "@/lib/validation";

type LoginOutcome =
  | { result: "ok"; user: { userId: number; loginId: string; userNm: string } }
  | { result: "fail" }
  | { result: "locked" };

/**
 * POST /api/auth/login 로그인 { loginId, password } (tech-design.md 3장, SCR-001, R-028)
 * - 아이디는 앞뒤 공백을 없애고 소문자로 바꿔 찾는다. 아이디가 없는지 비밀번호가 틀렸는지 구분하지 않는다
 * - 잠긴 계정은 비밀번호가 맞아도 거절하고("계정이 잠겼습니다"), 실패 횟수를 더 올리지 않는다
 * - 비밀번호가 틀리면 실패 횟수를 1 올리고, 허용 횟수(SYS_CONFIG/LOGIN_FAIL_LIMIT, 기본 5)에 이르면 잠근다
 *   (잠기는 순간의 실패에도 잠금 문구)
 * - 성공하면 실패 횟수를 0으로 되돌린다
 * - 실패 횟수·잠금 처리는 한 트랜잭션에서 사용자 행을 잠그고(FOR UPDATE) 해서 동시 요청에도 횟수가 틀리지 않게 한다
 * - 로그인 시도로 바뀌는 실패 횟수·잠금은 수정일시(upd_dt)를 바꾸지 않는다 (D-034)
 */
export const POST = withErrors(async (request: NextRequest) => {
  const body = await readJsonObject(request);
  if (!body) return errorJson(400, BAD_REQUEST_MESSAGE);
  const loginId = typeof body.loginId === "string" ? body.loginId : "";
  const password = typeof body.password === "string" ? body.password : "";

  const errors: { field: string; message: string }[] = [];
  if (isBlank(loginId)) errors.push({ field: "loginId", message: "아이디를 입력하세요." });
  if (isBlank(password)) errors.push({ field: "password", message: "비밀번호를 입력하세요." });
  if (errors.length > 0) return errorJson(400, "입력값을 확인하세요.", errors);

  const outcome = await withTransaction<LoginOutcome>(async (client) => {
    const { rows } = await client.query<{
      user_id: string;
      login_id: string;
      user_nm: string;
      pwd_hash: string;
      login_fail_cnt: number;
      lock_yn: boolean;
    }>(
      `SELECT user_id, login_id, user_nm, pwd_hash, login_fail_cnt, lock_yn
       FROM user_mst WHERE login_id = $1
       FOR UPDATE`,
      [loginId.trim().toLowerCase()],
    );
    const user = rows[0];
    if (!user) {
      // 사용자가 없어도 해시 비교를 한 번 해서 응답 시간 차이를 줄인다
      await verifyPassword(password, await getDummyHash());
      return { result: "fail" };
    }
    if (user.lock_yn) return { result: "locked" };

    if (await verifyPassword(password, user.pwd_hash)) {
      if (user.login_fail_cnt !== 0) {
        await client.query("UPDATE user_mst SET login_fail_cnt = 0 WHERE user_id = $1", [user.user_id]);
      }
      return {
        result: "ok",
        user: { userId: Number(user.user_id), loginId: user.login_id, userNm: user.user_nm },
      };
    }

    const failCnt = user.login_fail_cnt + 1;
    const lock = failCnt >= (await getLoginFailLimit(client));
    await client.query("UPDATE user_mst SET login_fail_cnt = $2, lock_yn = $3 WHERE user_id = $1", [
      user.user_id,
      failCnt,
      lock,
    ]);
    return { result: lock ? "locked" : "fail" };
  });

  if (outcome.result === "locked") return errorJson(401, ACCOUNT_LOCKED_MESSAGE);
  if (outcome.result === "fail") return errorJson(401, LOGIN_FAILED_MESSAGE);

  // 권한은 쿠키에 담지 않는다. 화면은 GET /api/auth/me, /api/auth/menus 로 DB 의 현재 권한을 읽는다
  const res = NextResponse.json({ userNm: outcome.user.userNm, loginId: outcome.user.loginId });
  res.cookies.set(SESSION_COOKIE, createSessionValue(outcome.user), sessionCookieOptions);
  return res;
});
