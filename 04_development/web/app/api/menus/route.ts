import { getPool } from "@/lib/server/db";
import { menuMstSpec } from "@/lib/server/authSave";
import { withScreen } from "@/lib/server/permission";
import { CORE_MENU_URLS } from "@/lib/permissionRules";

/**
 * GET /api/menus?keyword= 대메뉴(menu_mst) 조회. keyword 는 메뉴코드 또는 대메뉴명에 포함 (대소문자 구분 없음)
 * 각 대메뉴의 소메뉴 수(dtlCount)와 핵심 화면 소메뉴가 있는지(hasCoreDtl)를 함께 돌려준다.
 * 화면에서 소메뉴가 있는 대메뉴 삭제와 핵심 화면 대메뉴의 미사용을 막는 데 쓴다.
 */
export const GET = withScreen("GET /api/menus", async (request) => {
  const keyword = (request.nextUrl.searchParams.get("keyword") ?? "").trim().toLowerCase();
  const { rows } = await getPool().query(
    `SELECT ${menuMstSpec.columns},
            (SELECT count(*) FROM menu_dtl d WHERE d.menu_cd = m.menu_cd)::int AS dtl_count,
            EXISTS (SELECT 1 FROM menu_dtl d WHERE d.menu_cd = m.menu_cd AND d.menu_url = ANY($2)) AS has_core
     FROM menu_mst m
     WHERE ($1 = '' OR strpos(lower(menu_cd), $1) > 0 OR strpos(lower(menu_nm), $1) > 0)
     ORDER BY sort_ord, menu_cd`,
    [keyword, CORE_MENU_URLS],
  );
  return Response.json({
    items: rows.map((r) => ({
      ...menuMstSpec.toApi(r),
      dtlCount: Number(r.dtl_count),
      hasCoreDtl: Boolean(r.has_core),
    })),
  });
});
