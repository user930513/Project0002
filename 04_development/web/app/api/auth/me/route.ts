import { getPool } from "@/lib/server/db";
import { UNAUTHORIZED_MESSAGE, errorJson, withUser } from "@/lib/server/http";
import { loadUserAuth } from "@/lib/server/permission";
import type { CurrentUser } from "@/lib/types";

/** GET /api/auth/me 현재 사용자 (이름, 이메일, 그룹·롤). 쿠키가 아니라 DB 의 현재 값 */
export const GET = withUser(async (_request, user) => {
  const auth = await loadUserAuth(getPool(), user.userId);
  // 쿠키는 맞지만 사용자가 지워진 경우
  if (!auth) return errorJson(401, UNAUTHORIZED_MESSAGE);
  const body: CurrentUser = {
    userId: auth.userId,
    userNm: auth.userNm,
    email: auth.email,
    grpCd: auth.grpCd,
    grpNm: auth.grpNm ?? "",
    roleCd: auth.roleCd ?? "",
  };
  return Response.json(body);
});
