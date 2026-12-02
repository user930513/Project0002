import { getPool } from "@/lib/server/db";
import { UNAUTHORIZED_MESSAGE, errorJson, withUser } from "@/lib/server/http";

/** GET /api/auth/me 현재 사용자 (이름, 이메일, 권한) */
export const GET = withUser(async (_request, user) => {
  const { rows } = await getPool().query<{ name: string; email: string; role: string }>(
    "SELECT name, email, role FROM users WHERE id = $1",
    [user.id],
  );
  // 쿠키는 맞지만 사용자가 지워진 경우
  if (!rows[0]) return errorJson(401, UNAUTHORIZED_MESSAGE);
  return Response.json(rows[0]);
});
