import { getPool } from "@/lib/server/db";
import { UNAUTHORIZED_MESSAGE, errorJson, withUser } from "@/lib/server/http";

/** GET /api/auth/me 현재 사용자 (이름, 이메일, 권한). 권한은 쿠키가 아니라 DB 의 현재 값 */
export const GET = withUser(async (_request, user) => {
  const { rows } = await getPool().query<{ user_nm: string; email: string; role_cd: string }>(
    "SELECT user_nm, email, role_cd FROM user_mst WHERE user_id = $1",
    [user.userId],
  );
  // 쿠키는 맞지만 사용자가 지워진 경우
  if (!rows[0]) return errorJson(401, UNAUTHORIZED_MESSAGE);
  return Response.json({ userNm: rows[0].user_nm, email: rows[0].email, roleCd: rows[0].role_cd });
});
