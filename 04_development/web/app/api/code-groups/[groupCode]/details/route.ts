import { getPool } from "@/lib/server/db";
import { errorJson, withUser } from "@/lib/server/http";
import { codeDetailSpec } from "@/lib/server/codeSave";

/** GET /api/code-groups/{groupCode}/details 상세코드 조회 */
export const GET = withUser(
  async (_request, _user, ctx: RouteContext<"/api/code-groups/[groupCode]/details">) => {
    const { groupCode } = await ctx.params;
    const pool = getPool();
    const g = await pool.query("SELECT 1 FROM code_group WHERE group_code = $1", [groupCode]);
    if (g.rowCount === 0) return errorJson(404, "코드그룹을 찾을 수 없습니다. 다시 조회하세요.");
    const { rows } = await pool.query(
      `SELECT ${codeDetailSpec.columns} FROM code_detail WHERE group_code = $1 ORDER BY sort_order, code`,
      [groupCode],
    );
    return Response.json({ items: rows.map(codeDetailSpec.toApi) });
  },
);
