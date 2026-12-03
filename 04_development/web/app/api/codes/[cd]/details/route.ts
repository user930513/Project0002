import { getPool } from "@/lib/server/db";
import { errorJson } from "@/lib/server/http";
import { CD_NOT_FOUND_MESSAGE, cdDtlSpec } from "@/lib/server/codeSave";
import { withScreen } from "@/lib/server/permission";

/** GET /api/codes/{cd}/details 상세코드(cd_dtl) 조회 */
export const GET = withScreen(
  "GET /api/codes/{cd}/details",
  async (_request, _user, ctx: RouteContext<"/api/codes/[cd]/details">) => {
    const { cd } = await ctx.params;
    const pool = getPool();
    const m = await pool.query("SELECT 1 FROM cd_mst WHERE cd = $1", [cd]);
    if (m.rowCount === 0) return errorJson(404, CD_NOT_FOUND_MESSAGE);
    const { rows } = await pool.query(
      `SELECT ${cdDtlSpec.columns} FROM cd_dtl WHERE cd = $1 ORDER BY sort_ord, dtl_cd`,
      [cd],
    );
    return Response.json({ items: rows.map(cdDtlSpec.toApi) });
  },
);
