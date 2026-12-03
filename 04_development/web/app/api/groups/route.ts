import { getPool } from "@/lib/server/db";
import { userGrpSpec } from "@/lib/server/authSave";
import { withScreen } from "@/lib/server/permission";

/**
 * GET /api/groups?keyword= 그룹(user_grp) 조회. keyword 는 그룹코드 또는 그룹명에 포함 (대소문자 구분 없음)
 * 그룹 관리 조회 권한, 또는 사용자 관리 조회 권한(그룹 선택 목록)으로 쓸 수 있다 (tech-design.md 5장).
 * 각 그룹의 소속 사용자 수(userCount)를 함께 돌려준다. 화면에서 사용자가 있는 그룹 삭제를 막는 데 쓴다.
 */
export const GET = withScreen("GET /api/groups", async (request) => {
  const keyword = (request.nextUrl.searchParams.get("keyword") ?? "").trim().toLowerCase();
  const { rows } = await getPool().query(
    `SELECT ${userGrpSpec.columns},
            (SELECT count(*) FROM user_mst u WHERE u.grp_cd = g.grp_cd)::int AS user_count
     FROM user_grp g
     WHERE ($1 = '' OR strpos(lower(grp_cd), $1) > 0 OR strpos(lower(grp_nm), $1) > 0)
     ORDER BY sort_ord, grp_cd`,
    [keyword],
  );
  return Response.json({
    items: rows.map((r) => ({ ...userGrpSpec.toApi(r), userCount: Number(r.user_count) })),
  });
});
