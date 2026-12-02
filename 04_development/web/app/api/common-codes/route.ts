import { getPool } from "@/lib/server/db";
import { errorJson, withUser } from "@/lib/server/http";
import { commonCodeSpec } from "@/lib/server/codeSave";

/**
 * GET /api/common-codes?keyword=&useYn= 공통코드 조회
 * - keyword: 코드 또는 코드명에 포함 (대소문자 구분 없음)
 * - useYn: Y(사용) / N(미사용) / 없음(전체)
 */
export const GET = withUser(async (request) => {
  const sp = request.nextUrl.searchParams;
  const keyword = (sp.get("keyword") ?? "").trim().toLowerCase();
  const useYn = sp.get("useYn") ?? "";
  if (!["", "Y", "N"].includes(useYn)) return errorJson(400, "사용여부 값이 올바르지 않습니다.");

  const { rows } = await getPool().query(
    `SELECT ${commonCodeSpec.columns} FROM common_code
     WHERE ($1 = '' OR strpos(lower(code), $1) > 0 OR strpos(lower(code_name), $1) > 0)
       AND ($2 = '' OR use_yn = ($2 = 'Y'))
     ORDER BY sort_order, code`,
    [keyword, useYn],
  );
  return Response.json({ items: rows.map(commonCodeSpec.toApi) });
});
