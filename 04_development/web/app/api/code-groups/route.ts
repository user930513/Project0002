import { getPool } from "@/lib/server/db";
import { withUser } from "@/lib/server/http";
import { codeGroupSpec } from "@/lib/server/codeSave";

/**
 * GET /api/code-groups?keyword= 코드그룹 조회
 * 각 그룹에 저장된 상세코드 수(detailCount)를 함께 돌려준다. 화면에서 상세코드가 있는 그룹 삭제를 막는 데 쓴다.
 */
export const GET = withUser(async (request) => {
  const keyword = (request.nextUrl.searchParams.get("keyword") ?? "").trim().toLowerCase();
  const { rows } = await getPool().query(
    `SELECT ${codeGroupSpec.columns},
            (SELECT count(*) FROM code_detail d WHERE d.group_code = g.group_code)::int AS detail_count
     FROM code_group g
     WHERE ($1 = '' OR strpos(lower(group_code), $1) > 0 OR strpos(lower(group_name), $1) > 0)
     ORDER BY group_code`,
    [keyword],
  );
  return Response.json({
    items: rows.map((r) => ({ ...codeGroupSpec.toApi(r), detailCount: Number(r.detail_count) })),
  });
});
