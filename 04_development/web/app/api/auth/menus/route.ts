import { getPool } from "@/lib/server/db";
import { UNAUTHORIZED_MESSAGE, errorJson, withUser } from "@/lib/server/http";
import { getMyMenus, loadUserAuth } from "@/lib/server/permission";

/**
 * GET /api/auth/menus 현재 사용자가 조회할 수 있는 메뉴(대메뉴·소메뉴)와 화면별 저장 권한.
 * 좌측 메뉴, 첫 허용 화면 이동, 조회 전용 표시에 쓴다. 요청마다 DB 에서 다시 계산한다 (lib/server/permission.ts)
 */
export const GET = withUser(async (_request, user) => {
  const pool = getPool();
  const auth = await loadUserAuth(pool, user.userId);
  if (!auth) return errorJson(401, UNAUTHORIZED_MESSAGE);
  return Response.json(await getMyMenus(pool, auth));
});
