import { getPool } from "@/lib/server/db";
import { SEARCH_VALUE_INVALID, errorJson } from "@/lib/server/http";
import { withScreen } from "@/lib/server/permission";
import { USER_COLUMNS, userToApi } from "@/lib/server/userSave";

/** 검색 조건 잠금 콤보의 값: 빈 값(전체) / true(잠김) / false(정상) (R-031) */
const LOCK_FILTER_VALUES = ["", "true", "false"];

/**
 * GET /api/users?keyword=&grpCd=&lockYn= 사용자 조회 (사용자 관리 조회 권한. 권한은 매번 DB 에서 확인)
 * - keyword: 아이디·이름·이메일에 포함 (대소문자 구분 없음, D-031)
 * - grpCd: 그룹코드 / 빈 값(전체). 저장된 그룹(미사용 포함)이 아니면 400 (콤보 목록 밖 값, R-031)
 * - lockYn: true(잠김) / false(정상) / 빈 값(전체). 그 밖의 값은 400
 * 조회 순서는 사용자 번호(가입 순). 비밀번호 해시는 내보내지 않는다.
 */
export const GET = withScreen("GET /api/users", async (request) => {
  const params = request.nextUrl.searchParams;
  const keyword = (params.get("keyword") ?? "").trim().toLowerCase();
  const grpCd = params.get("grpCd") ?? "";
  const lockYn = params.get("lockYn") ?? "";
  const pool = getPool();

  if (!LOCK_FILTER_VALUES.includes(lockYn)) return errorJson(400, SEARCH_VALUE_INVALID);
  if (grpCd !== "") {
    const g = await pool.query("SELECT 1 FROM user_grp WHERE grp_cd = $1", [grpCd]);
    if (g.rowCount === 0) return errorJson(400, SEARCH_VALUE_INVALID);
  }

  const { rows } = await pool.query(
    `SELECT ${USER_COLUMNS}
     FROM user_mst
     WHERE ($1 = '' OR strpos(login_id, $1) > 0 OR strpos(lower(user_nm), $1) > 0
            OR strpos(lower(coalesce(email, '')), $1) > 0)
       AND ($2 = '' OR grp_cd = $2)
       AND ($3 = '' OR lock_yn = ($3 = 'true'))
     ORDER BY user_id`,
    [keyword, grpCd, lockYn],
  );
  return Response.json({ items: rows.map(userToApi) });
});
