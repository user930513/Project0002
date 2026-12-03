import { getPool } from "@/lib/server/db";
import { roleMstSpec } from "@/lib/server/authSave";
import { withScreen } from "@/lib/server/permission";

/**
 * GET /api/roles?keyword= 롤(role_mst) 조회. keyword 는 롤코드 또는 롤명에 포함 (대소문자 구분 없음)
 * 롤 관리 조회 권한, 또는 그룹 관리 조회 권한(롤 선택 목록)으로 쓸 수 있다 (tech-design.md 5장).
 * 각 롤을 쓰는 그룹 수(grpCount)를 함께 돌려준다. 화면에서 그룹이 쓰는 롤 삭제를 막는 데 쓴다.
 */
export const GET = withScreen("GET /api/roles", async (request) => {
  const keyword = (request.nextUrl.searchParams.get("keyword") ?? "").trim().toLowerCase();
  const { rows } = await getPool().query(
    `SELECT ${roleMstSpec.columns},
            (SELECT count(*) FROM user_grp g WHERE g.role_cd = r.role_cd)::int AS grp_count
     FROM role_mst r
     WHERE ($1 = '' OR strpos(lower(role_cd), $1) > 0 OR strpos(lower(role_nm), $1) > 0)
     ORDER BY sort_ord, role_cd`,
    [keyword],
  );
  return Response.json({
    items: rows.map((r) => ({ ...roleMstSpec.toApi(r), grpCount: Number(r.grp_count) })),
  });
});
