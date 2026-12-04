import { getPool } from "@/lib/server/db";
import { UNAUTHORIZED_MESSAGE, errorJson, withUser } from "@/lib/server/http";
import { loadUserAuth } from "@/lib/server/permission";
import { getPwdChgCycle, isPwdChangeDue } from "@/lib/server/sysConfig";
import type { CurrentUser } from "@/lib/types";

/**
 * GET /api/auth/me 현재 사용자 (아이디, 이름, 이메일, 그룹·롤, 비밀번호 변경 안내 여부). 쿠키가 아니라 DB 의 현재 값.
 * pwdChangeDue: 마지막 비밀번호 변경일시 + 주기(SYS_CONFIG/PWD_CHG_CYCLE, 기본 12개월) ≤ 지금 (tech-design.md 3장, R-029).
 * 주기는 요청마다 DB 에서 읽는다.
 */
export const GET = withUser(async (_request, user) => {
  const pool = getPool();
  const auth = await loadUserAuth(pool, user.userId);
  // 쿠키는 맞지만 사용자가 지워진 경우
  if (!auth) return errorJson(401, UNAUTHORIZED_MESSAGE);
  const pwdChgCycle = await getPwdChgCycle(pool);
  const body: CurrentUser = {
    userId: auth.userId,
    loginId: auth.loginId,
    userNm: auth.userNm,
    email: auth.email,
    grpCd: auth.grpCd,
    grpNm: auth.grpNm ?? "",
    roleCd: auth.roleCd ?? "",
    pwdChangeDue: isPwdChangeDue(auth.pwdChgDt, pwdChgCycle),
    pwdChgCycle,
  };
  return Response.json(body);
});
