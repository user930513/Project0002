import { getPool } from "@/lib/server/db";
import { errorJson } from "@/lib/server/http";
import { MENU_NOT_FOUND_MESSAGE, menuDtlSpec } from "@/lib/server/authSave";
import { withScreen } from "@/lib/server/permission";

/** GET /api/menus/{menuCd}/details 소메뉴(menu_dtl) 조회 */
export const GET = withScreen(
  "GET /api/menus/{menuCd}/details",
  async (_request, _user, ctx: RouteContext<"/api/menus/[menuCd]/details">) => {
    const { menuCd } = await ctx.params;
    const pool = getPool();
    const m = await pool.query("SELECT 1 FROM menu_mst WHERE menu_cd = $1", [menuCd]);
    if (m.rowCount === 0) return errorJson(404, MENU_NOT_FOUND_MESSAGE);
    const { rows } = await pool.query(
      `SELECT ${menuDtlSpec.columns} FROM menu_dtl WHERE menu_cd = $1 ORDER BY sort_ord, menu_dtl_cd`,
      [menuCd],
    );
    return Response.json({ items: rows.map(menuDtlSpec.toApi) });
  },
);
