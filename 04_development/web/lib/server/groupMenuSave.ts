import type { PoolClient } from "pg";
import type { SaveRowError } from "../codeRules";
import type { GroupMenuPerm } from "../types";
import {
  GROUP_ADMIN_URL,
  SAVE_NEEDS_READ,
  SELF_GRP_ADMIN_SAVE,
  TOP_LEVEL_SAVE_REJECTED,
  TOP_ROLE_LEVEL,
} from "../permissionRules";
import { ValidationFailed, VALIDATION_FAILED_MESSAGE, isObject } from "./codeSave";
import { getPool, withTransaction } from "./db";
import { BAD_REQUEST_MESSAGE, errorJson } from "./http";
import { loadMyGroupForSave } from "./permission";
import type { SessionUser } from "./session";

/**
 * 그룹별 화면 권한 (menu_user_role, SCR-006 아래 grid).
 * 조회: 대메뉴·소메뉴가 모두 "사용"인 모든 소메뉴 + 그 그룹의 조회·저장 (대메뉴 정렬순서 → 소메뉴 정렬순서, D-029)
 * 저장: { updated: [{ menuCd, menuDtlCd, readYn, saveYn }] }. 행 추가·삭제는 없고, 행이 없으면 새로 만든다(upsert).
 * - 한 번의 저장은 트랜잭션 하나.
 * - 저장 권한은 조회 권한이 있을 때만 (DB CHECK 와 같음)
 * - 본인 보호: 본인 그룹의 그룹 관리(/groups) 저장 권한은 끌 수 없다 (D-028). 본인 그룹은 DB 의 현재 값으로 판단
 * - 그룹의 롤이 최고 레벨이면 저장을 거절한다 (400, D-031). 화면은 잠그고 [저장]을 숨긴다 (SCR-006)
 */

export const GRP_NOT_FOUND_MESSAGE = "그룹을 찾을 수 없습니다. 다시 조회하세요.";
const MENU_DTL_NOT_FOUND = "저장된 데이터에 없는 화면입니다. 다시 조회하세요.";

export async function loadGroupMenus(grpCd: string): Promise<GroupMenuPerm[] | null> {
  const pool = getPool();
  const g = await pool.query("SELECT 1 FROM user_grp WHERE grp_cd = $1", [grpCd]);
  if (g.rowCount === 0) return null;
  const { rows } = await pool.query(
    `SELECT d.menu_cd, m.menu_nm, d.menu_dtl_cd, d.menu_dtl_nm, d.menu_url,
            coalesce(p.read_yn, false) AS read_yn, coalesce(p.read_yn AND p.save_yn, false) AS save_yn
     FROM menu_dtl d
     JOIN menu_mst m ON m.menu_cd = d.menu_cd
     LEFT JOIN menu_user_role p ON p.grp_cd = $1 AND p.menu_cd = d.menu_cd AND p.menu_dtl_cd = d.menu_dtl_cd
     WHERE d.use_yn AND m.use_yn
     ORDER BY m.sort_ord, m.menu_cd, d.sort_ord, d.menu_dtl_cd`,
    [grpCd],
  );
  return rows.map((r) => ({
    menuCd: r.menu_cd,
    menuDtlCd: r.menu_dtl_cd,
    menuNm: r.menu_nm,
    menuDtlNm: r.menu_dtl_nm,
    menuUrl: r.menu_url,
    readYn: r.read_yn,
    saveYn: r.save_yn,
  }));
}

export async function saveGroupMenus(
  body: Record<string, unknown> | null,
  grpCd: string,
  me: SessionUser,
): Promise<Response> {
  const updated = body?.updated;
  if (
    !body ||
    !Array.isArray(updated) ||
    !updated.every(isObject) ||
    ["created", "deleted"].some((k) => Array.isArray(body[k]) && (body[k] as unknown[]).length > 0)
  )
    return errorJson(400, BAD_REQUEST_MESSAGE);

  try {
    const count = await withTransaction(async (client: PoolClient) => {
      // 그룹과 그 롤을 잠가 저장하는 동안 롤·레벨이 바뀌지 않게 한다 (user_grp.role_cd 는 NOT NULL)
      const g = await client.query<{ role_lvl: number }>(
        `SELECT r.role_lvl
         FROM user_grp g JOIN role_mst r ON r.role_cd = g.role_cd
         WHERE g.grp_cd = $1
         FOR SHARE OF g, r`,
        [grpCd],
      );
      if (g.rowCount === 0) throw new ValidationFailed(404, GRP_NOT_FOUND_MESSAGE, []);
      if (Number(g.rows[0].role_lvl) === TOP_ROLE_LEVEL) throw new ValidationFailed(400, TOP_LEVEL_SAVE_REJECTED, []);
      const mine = await loadMyGroupForSave(client, me.userId);

      const dtls = new Map(
        (
          await client.query<{ menu_cd: string; menu_dtl_cd: string; menu_url: string }>(
            "SELECT menu_cd, menu_dtl_cd, menu_url FROM menu_dtl FOR SHARE",
          )
        ).rows.map((r) => [`${r.menu_cd}/${r.menu_dtl_cd}`, r]),
      );

      const errors: SaveRowError[] = [];
      const seen = new Map<string, number>();
      const rows: { menuCd: string; menuDtlCd: string; readYn: boolean; saveYn: boolean }[] = [];
      for (const item of updated) {
        if (typeof item.menuCd === "string" && typeof item.menuDtlCd === "string") {
          const k = `${item.menuCd}/${item.menuDtlCd}`;
          seen.set(k, (seen.get(k) ?? 0) + 1);
        }
      }
      updated.forEach((item, i) => {
        const { menuCd, menuDtlCd, readYn, saveYn } = item;
        if (
          typeof menuCd !== "string" ||
          typeof menuDtlCd !== "string" ||
          typeof readYn !== "boolean" ||
          typeof saveYn !== "boolean"
        ) {
          errors.push({ section: "updated", index: i, key: "", message: BAD_REQUEST_MESSAGE });
          return;
        }
        const k = `${menuCd}/${menuDtlCd}`;
        const push = (message: string) => errors.push({ section: "updated", index: i, key: k, message });
        const dtl = dtls.get(k);
        if ((seen.get(k) ?? 0) > 1) push("같은 화면을 한 번에 여러 번 저장할 수 없습니다.");
        if (!dtl) push(MENU_DTL_NOT_FOUND);
        if (saveYn && !readYn) push(SAVE_NEEDS_READ);
        if (!mine) push("로그인한 사용자를 찾을 수 없습니다. 다시 로그인하세요.");
        else if (grpCd === mine.grpCd && dtl?.menu_url === GROUP_ADMIN_URL && !saveYn) push(SELF_GRP_ADMIN_SAVE);
        rows.push({ menuCd, menuDtlCd, readYn, saveYn });
      });
      if (errors.length > 0) throw new ValidationFailed(400, VALIDATION_FAILED_MESSAGE, errors);

      for (const r of rows) {
        await client.query(
          `INSERT INTO menu_user_role (grp_cd, menu_cd, menu_dtl_cd, read_yn, save_yn) VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (grp_cd, menu_cd, menu_dtl_cd)
           DO UPDATE SET read_yn = EXCLUDED.read_yn, save_yn = EXCLUDED.save_yn, upd_dt = now()`,
          [grpCd, r.menuCd, r.menuDtlCd, r.readYn, r.saveYn],
        );
      }
      return rows.length;
    });
    return Response.json({
      message: `저장했습니다. (수정 ${count}건)`,
      counts: { created: 0, updated: count, deleted: 0 },
      saved: [],
    });
  } catch (e) {
    if (e instanceof ValidationFailed) return errorJson(e.status, e.errorMessage, e.rowErrors);
    throw e;
  }
}
