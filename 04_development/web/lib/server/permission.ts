import type { NextRequest } from "next/server";
import type { Pool, PoolClient } from "pg";
import type { MenuTreeItem, MyMenus, ScreenPermission } from "../types";
import { MENU_ADMIN_URL, TOP_ROLE_LEVEL } from "../permissionRules";
import { getPool } from "./db";
import { UNAUTHORIZED_MESSAGE, errorJson, withUser } from "./http";
import type { SessionUser } from "./session";

/**
 * 화면 권한 판단 (tech-design.md 3장 권한·5장 화면 권한 확인, screen-design.md 4장, D-027).
 * - 권한 판단은 이 파일의 screenPermission 한 곳에서만 한다. 좌측 메뉴(GET /api/auth/menus)와 모든 화면 API 가 이것을 쓴다.
 * - 화면(SCR)과 API 의 대응은 아래 API_ACCESS 한 곳에 둔다.
 * - 권한은 쿠키에 담지 않고, 요청마다 DB 에서 다시 확인한다. 그래서 권한을 바꾸면 로그인 유지 중인 사용자에게도 바로 적용된다.
 */

type Db = Pick<Pool | PoolClient, "query">;

/** 화면(소메뉴) 경로 (screen-design.md 2장) */
export const SCREEN = {
  /** SCR-004 사용자 관리 */
  USERS: "/users",
  /** SCR-005 코드 관리 */
  CODES: "/codes",
  /** SCR-006 그룹 관리 */
  GROUPS: "/groups",
  /** SCR-007 롤 관리 */
  ROLES: "/roles",
  /** SCR-008 메뉴 관리 */
  MENUS: "/menus",
} as const;
type ScreenUrl = (typeof SCREEN)[keyof typeof SCREEN];

/**
 * API → 필요한 화면 권한 (tech-design.md 5장).
 * - read: 나열한 화면 중 하나라도 조회 권한이 있으면 허용
 * - save: 그 화면의 저장 권한이 있어야 허용
 * 그룹·롤 목록 조회는 그 목록을 선택 목록으로 쓰는 화면의 조회 권한으로도 허용한다
 * (사용자 관리의 그룹 선택, 그룹 관리의 롤 선택. tech-design.md 5장).
 */
export const API_ACCESS = {
  "GET /api/users": { read: [SCREEN.USERS] },
  "POST /api/users/save": { save: SCREEN.USERS },
  "GET /api/codes": { read: [SCREEN.CODES] },
  "POST /api/codes/save": { save: SCREEN.CODES },
  "GET /api/codes/{cd}/details": { read: [SCREEN.CODES] },
  "POST /api/codes/{cd}/details/save": { save: SCREEN.CODES },
  "GET /api/groups": { read: [SCREEN.GROUPS, SCREEN.USERS] },
  "POST /api/groups/save": { save: SCREEN.GROUPS },
  "GET /api/groups/{grpCd}/menus": { read: [SCREEN.GROUPS] },
  "POST /api/groups/{grpCd}/menus/save": { save: SCREEN.GROUPS },
  "GET /api/roles": { read: [SCREEN.ROLES, SCREEN.GROUPS] },
  "POST /api/roles/save": { save: SCREEN.ROLES },
  "GET /api/menus": { read: [SCREEN.MENUS] },
  "POST /api/menus/save": { save: SCREEN.MENUS },
  "GET /api/menus/{menuCd}/details": { read: [SCREEN.MENUS] },
  "POST /api/menus/{menuCd}/details/save": { save: SCREEN.MENUS },
} as const satisfies Record<string, { read: readonly ScreenUrl[] } | { save: ScreenUrl }>;
export type ApiName = keyof typeof API_ACCESS;

export const READ_FORBIDDEN_MESSAGE = "이 화면을 조회할 권한이 없습니다.";
export const SAVE_FORBIDDEN_MESSAGE = "이 화면에 저장할 권한이 없습니다.";

const NONE: ScreenPermission = { read: false, save: false };
const ALL: ScreenPermission = { read: true, save: true };

/** 로그인 사용자의 그룹·롤 (요청마다 DB 에서 읽는다) */
export interface UserAuth {
  userId: number;
  loginId: string;
  email: string | null;
  userNm: string;
  /** 비밀번호 마지막 변경일시 (R-029) */
  pwdChgDt: Date;
  grpCd: string;
  /** 그룹이 없으면 null (FK 가 있어 보통은 없을 수 없다) */
  grpNm: string | null;
  grpUseYn: boolean | null;
  roleCd: string | null;
  roleLvl: number | null;
  roleUseYn: boolean | null;
}

/** 사용자 → 그룹 → 롤 (tech-design.md 3장). 사용자가 없으면 null */
export async function loadUserAuth(db: Db, userId: number): Promise<UserAuth | null> {
  const { rows } = await db.query(
    `SELECT u.user_id, u.login_id, u.email, u.user_nm, u.pwd_chg_dt, u.grp_cd, g.grp_nm, g.use_yn AS grp_use_yn,
            g.role_cd, r.role_lvl, r.use_yn AS role_use_yn
     FROM user_mst u
     LEFT JOIN user_grp g ON g.grp_cd = u.grp_cd
     LEFT JOIN role_mst r ON r.role_cd = g.role_cd
     WHERE u.user_id = $1`,
    [userId],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    userId: Number(r.user_id),
    loginId: String(r.login_id),
    email: r.email ?? null,
    userNm: String(r.user_nm),
    pwdChgDt: r.pwd_chg_dt,
    grpCd: String(r.grp_cd),
    grpNm: r.grp_nm ?? null,
    grpUseYn: r.grp_use_yn ?? null,
    roleCd: r.role_cd ?? null,
    roleLvl: r.role_lvl === null || r.role_lvl === undefined ? null : Number(r.role_lvl),
    roleUseYn: r.role_use_yn ?? null,
  };
}

/** 소메뉴 1개와 그 사용자 그룹의 권한 행 */
interface ScreenRow {
  menuCd: string;
  menuNm: string;
  mstUseYn: boolean;
  menuDtlCd: string;
  menuDtlNm: string;
  menuUrl: string;
  dtlUseYn: boolean;
  /** menu_user_role 행이 없으면 null */
  readYn: boolean | null;
  saveYn: boolean | null;
}

/** 소메뉴 목록 (대메뉴 정렬순서 → 소메뉴 정렬순서)과 그룹의 권한 행. url 을 주면 그 화면만 */
async function loadScreenRows(db: Db, grpCd: string, url?: string): Promise<ScreenRow[]> {
  const params: unknown[] = [grpCd];
  if (url !== undefined) params.push(url);
  const { rows } = await db.query(
    `SELECT d.menu_cd, m.menu_nm, m.use_yn AS mst_use_yn, d.menu_dtl_cd, d.menu_dtl_nm, d.menu_url,
            d.use_yn AS dtl_use_yn, p.read_yn, p.save_yn
     FROM menu_dtl d
     JOIN menu_mst m ON m.menu_cd = d.menu_cd
     LEFT JOIN menu_user_role p
       ON p.grp_cd = $1 AND p.menu_cd = d.menu_cd AND p.menu_dtl_cd = d.menu_dtl_cd
     ${url !== undefined ? "WHERE d.menu_url = $2" : ""}
     ORDER BY m.sort_ord, m.menu_cd, d.sort_ord, d.menu_dtl_cd`,
    params,
  );
  return rows.map((r) => ({
    menuCd: r.menu_cd,
    menuNm: r.menu_nm,
    mstUseYn: r.mst_use_yn,
    menuDtlCd: r.menu_dtl_cd,
    menuDtlNm: r.menu_dtl_nm,
    menuUrl: r.menu_url,
    dtlUseYn: r.dtl_use_yn,
    readYn: r.read_yn,
    saveYn: r.save_yn,
  }));
}

/**
 * 화면 하나의 권한 (권한 판단의 유일한 곳. 승인된 3차 목업 lib/permission.ts getScreenPermission 과 같은 규칙).
 * - 소메뉴·대메뉴가 "미사용"이면 아무도 못 씀(최고 레벨 포함). 단 메뉴 관리 화면은 제외 (메뉴를 되살릴 수 있게)
 * - 그룹이나 롤이 "미사용"이거나 없으면 권한 없음
 * - 최고 레벨(9)이면 조회·저장 모두
 * - 아니면 menu_user_role. 행이 없으면 없음, 저장은 조회가 있을 때만
 */
function screenPermission(auth: UserAuth, row: ScreenRow): ScreenPermission {
  if (row.menuUrl !== MENU_ADMIN_URL && (!row.dtlUseYn || !row.mstUseYn)) return NONE;
  if (!auth.grpUseYn || !auth.roleUseYn || auth.roleLvl === null) return NONE;
  if (auth.roleLvl === TOP_ROLE_LEVEL) return ALL;
  if (!row.readYn) return NONE;
  return { read: true, save: !!row.saveYn };
}

/** 경로 하나의 권한. 소메뉴에 등록되지 않은 경로는 권한 없음 */
export async function getScreenPermission(db: Db, auth: UserAuth, url: string): Promise<ScreenPermission> {
  const [row] = await loadScreenRows(db, auth.grpCd, url);
  return row ? screenPermission(auth, row) : NONE;
}

/**
 * 좌측 메뉴와 화면별 권한 (GET /api/auth/menus, screen-design.md 3장).
 * 좌측 메뉴: "사용" 대메뉴·소메뉴를 정렬순서대로, 조회 권한이 있는 소메뉴만. 표시할 소메뉴가 없는 대메뉴는 뺀다.
 */
export async function getMyMenus(db: Db, auth: UserAuth): Promise<MyMenus> {
  const rows = await loadScreenRows(db, auth.grpCd);
  const menus: MenuTreeItem[] = [];
  const screens: MyMenus["screens"] = {};
  for (const row of rows) {
    const p = screenPermission(auth, row);
    if (!p.read) continue;
    screens[row.menuUrl] = p;
    if (!row.mstUseYn || !row.dtlUseYn) continue;
    let mst = menus[menus.length - 1];
    if (!mst || mst.menuCd !== row.menuCd) {
      mst = { menuCd: row.menuCd, menuNm: row.menuNm, items: [] };
      menus.push(mst);
    }
    mst.items.push({
      menuCd: row.menuCd,
      menuDtlCd: row.menuDtlCd,
      menuDtlNm: row.menuDtlNm,
      menuUrl: row.menuUrl,
    });
  }
  return { menus, screens };
}

/** API 가 요구하는 화면 권한이 있는지 */
async function hasApiAccess(db: Db, auth: UserAuth, api: ApiName): Promise<boolean> {
  const access: { read?: readonly string[]; save?: string } = API_ACCESS[api];
  if (access.save) return (await getScreenPermission(db, auth, access.save)).save;
  for (const url of access.read ?? []) {
    if ((await getScreenPermission(db, auth, url)).read) return true;
  }
  return false;
}

/**
 * 화면 권한이 필요한 API.
 * 로그인하지 않았으면 401, 쿠키는 맞지만 사용자가 지워졌으면 401.
 * 요청마다 DB 에서 API_ACCESS[api] 의 화면 권한을 확인하고, 없으면 403 (조회 API 는 조회, 저장 API 는 저장 권한).
 */
export function withScreen<C>(
  api: ApiName,
  handler: (request: NextRequest, user: SessionUser, ctx: C) => Promise<Response>,
) {
  return withUser<C>(async (request, user, ctx) => {
    const pool = getPool();
    const auth = await loadUserAuth(pool, user.userId);
    if (!auth) return errorJson(401, UNAUTHORIZED_MESSAGE);
    if (!(await hasApiAccess(pool, auth, api))) {
      return errorJson(403, "save" in API_ACCESS[api] ? SAVE_FORBIDDEN_MESSAGE : READ_FORBIDDEN_MESSAGE);
    }
    return handler(request, user, ctx);
  });
}

/**
 * 저장 트랜잭션 안에서 읽는 로그인 사용자의 그룹·롤 (본인 보호 판단용, D-028·D-029).
 * 저장하는 동안 바뀌지 않도록 사용자 행을 잠근다. 사용자가 없으면 null
 */
export async function loadMyGroupForSave(
  client: PoolClient,
  userId: number,
): Promise<{ grpCd: string; roleCd: string | null } | null> {
  const { rows } = await client.query(
    `SELECT u.grp_cd, g.role_cd
     FROM user_mst u LEFT JOIN user_grp g ON g.grp_cd = u.grp_cd
     WHERE u.user_id = $1
     FOR SHARE OF u`,
    [userId],
  );
  return rows[0] ? { grpCd: rows[0].grp_cd, roleCd: rows[0].role_cd ?? null } : null;
}
