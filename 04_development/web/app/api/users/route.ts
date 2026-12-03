import { getPool } from "@/lib/server/db";
import { BAD_REQUEST_MESSAGE, errorJson, withAdmin } from "@/lib/server/http";
import { USER_COLUMNS, userToApi } from "@/lib/server/userSave";

/**
 * GET /api/users?keyword=&roleCd= 사용자 조회 (관리자만. 권한은 매번 DB 에서 확인)
 * - keyword: 이메일 또는 이름에 포함 (대소문자 구분 없음)
 * - roleCd: ADMIN / USER / 빈 값(전체)
 * 비밀번호 해시는 내보내지 않는다.
 */
export const GET = withAdmin(async (request) => {
  const params = request.nextUrl.searchParams;
  const keyword = (params.get("keyword") ?? "").trim().toLowerCase();
  const roleCd = params.get("roleCd") ?? "";
  if (roleCd !== "" && roleCd !== "ADMIN" && roleCd !== "USER") return errorJson(400, BAD_REQUEST_MESSAGE);

  const { rows } = await getPool().query(
    `SELECT ${USER_COLUMNS}
     FROM user_mst
     WHERE ($1 = '' OR strpos(lower(email), $1) > 0 OR strpos(lower(user_nm), $1) > 0)
       AND ($2 = '' OR role_cd = $2)
     ORDER BY user_id`,
    [keyword, roleCd],
  );
  return Response.json({ items: rows.map(userToApi) });
});
