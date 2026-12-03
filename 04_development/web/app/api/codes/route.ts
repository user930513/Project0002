import { getPool } from "@/lib/server/db";
import { withScreen } from "@/lib/server/permission";
import { cdMstSpec } from "@/lib/server/codeSave";

/**
 * GET /api/codes?keyword= 코드(cd_mst) 조회. keyword 는 코드 또는 코드명에 포함 (대소문자 구분 없음)
 * 각 코드에 저장된 상세코드 수(dtlCount)를 함께 돌려준다. 화면에서 상세코드가 있는 코드 삭제를 막는 데 쓴다.
 */
export const GET = withScreen("GET /api/codes", async (request) => {
  const keyword = (request.nextUrl.searchParams.get("keyword") ?? "").trim().toLowerCase();
  const { rows } = await getPool().query(
    `SELECT ${cdMstSpec.columns},
            (SELECT count(*) FROM cd_dtl d WHERE d.cd = m.cd)::int AS dtl_count
     FROM cd_mst m
     WHERE ($1 = '' OR strpos(lower(cd), $1) > 0 OR strpos(lower(cd_nm), $1) > 0)
     ORDER BY sort_ord, cd`,
    [keyword],
  );
  return Response.json({
    items: rows.map((r) => ({ ...cdMstSpec.toApi(r), dtlCount: Number(r.dtl_count) })),
  });
});
