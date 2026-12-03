import { getPool } from "@/lib/server/db";
import { withScreen } from "@/lib/server/permission";
import { USER_COLUMNS, userToApi } from "@/lib/server/userSave";

/**
 * GET /api/users?keyword=&grpCd= 사용자 조회 (사용자 관리 조회 권한. 권한은 매번 DB 에서 확인)
 * - keyword: 이메일 또는 이름에 포함 (대소문자 구분 없음)
 * - grpCd: 그룹코드 / 빈 값(전체)
 * 비밀번호 해시는 내보내지 않는다.
 */
export const GET = withScreen("GET /api/users", async (request) => {
  const params = request.nextUrl.searchParams;
  const keyword = (params.get("keyword") ?? "").trim().toLowerCase();
  const grpCd = params.get("grpCd") ?? "";

  const { rows } = await getPool().query(
    `SELECT ${USER_COLUMNS}
     FROM user_mst
     WHERE ($1 = '' OR strpos(lower(email), $1) > 0 OR strpos(lower(user_nm), $1) > 0)
       AND ($2 = '' OR grp_cd = $2)
     ORDER BY user_id`,
    [keyword, grpCd],
  );
  return Response.json({ items: rows.map(userToApi) });
});
