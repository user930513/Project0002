import { getPool } from "@/lib/server/db";
import { userGrpSpec } from "@/lib/server/authSave";
import { SEARCH_VALUE_INVALID, errorJson } from "@/lib/server/http";
import { withScreen } from "@/lib/server/permission";

/**
 * GET /api/groups?keyword=&roleCd= 그룹(user_grp) 조회.
 * - keyword: 그룹코드 또는 그룹명에 포함 (대소문자 구분 없음)
 * - roleCd: 롤코드 / 빈 값(전체). 저장된 롤(미사용 포함)이 아니면 400 (콤보 목록 밖 값, R-031)
 * 그룹 관리 조회 권한, 또는 사용자 관리 조회 권한(그룹 선택 목록)으로 쓸 수 있다 (tech-design.md 5장).
 * 각 그룹의 소속 사용자 수(userCount)를 함께 돌려준다. 화면에서 사용자가 있는 그룹 삭제를 막는 데 쓴다.
 */
export const GET = withScreen("GET /api/groups", async (request) => {
  const params = request.nextUrl.searchParams;
  const keyword = (params.get("keyword") ?? "").trim().toLowerCase();
  const roleCd = params.get("roleCd") ?? "";
  const pool = getPool();
  if (roleCd !== "") {
    const r = await pool.query("SELECT 1 FROM role_mst WHERE role_cd = $1", [roleCd]);
    if (r.rowCount === 0) return errorJson(400, SEARCH_VALUE_INVALID);
  }
  const { rows } = await pool.query(
    `SELECT ${userGrpSpec.columns},
            (SELECT count(*) FROM user_mst u WHERE u.grp_cd = g.grp_cd)::int AS user_count
     FROM user_grp g
     WHERE ($1 = '' OR strpos(lower(grp_cd), $1) > 0 OR strpos(lower(grp_nm), $1) > 0)
       AND ($2 = '' OR role_cd = $2)
     ORDER BY sort_ord, grp_cd`,
    [keyword, roleCd],
  );
  return Response.json({
    items: rows.map((r) => ({ ...userGrpSpec.toApi(r), userCount: Number(r.user_count) })),
  });
});
