import type { MenuDtl, MenuMst, RoleMst, UserGrp } from "../types";
import {
  CORE_DTL_DELETE,
  CORE_DTL_UNUSED,
  CORE_DTL_URL,
  CORE_MENU_URLS,
  CORE_MST_UNUSED,
  DEFAULT_GRP_CD,
  GRP_HAS_USERS,
  GRP_IS_DEFAULT,
  GRP_IS_MINE,
  MENU_HAS_DTL,
  ROLE_IN_USE,
  ROLE_IS_MINE,
  ROLE_REQUIRED,
  SELF_GRP_ROLE_CHANGE,
  SELF_GRP_UNUSED,
  SELF_ROLE_LVL_CHANGE,
  SELF_ROLE_UNUSED,
  menuUrlDuplicated,
  menuUrlIssues,
  roleLvlIssue,
} from "../permissionRules";
import { type CodeTableSpec, type SaveCheckContext, type SaveScope, INVALID, iso, parseText } from "./codeSave";
import { loadMyGroupForSave } from "./permission";

/**
 * 롤(role_mst)·그룹(user_grp)·대메뉴(menu_mst)·소메뉴(menu_dtl) 일괄 저장 설정 (SCR-006~008).
 * 저장 처리 자체는 코드 관리와 같은 saveCodeRows(codeSave.ts)를 쓰고, 여기에는 테이블별 규칙만 둔다.
 * 본인 보호·삭제 제한·핵심 화면 보호(D-028, D-029)는 화면을 거치지 않고 API 로 직접 보내도 여기서 거절한다.
 * "본인"은 쿠키가 아니라 저장 트랜잭션 안에서 DB 의 현재 소속 그룹으로 판단한다.
 */

export const NOT_LOGGED_IN_USER = "로그인한 사용자를 찾을 수 없습니다. 다시 로그인하세요.";
export const ROLE_NOT_FOUND = "저장된 데이터에 없는 롤입니다. 다시 조회하세요.";
export const ROLE_UNUSED_PICK = "사용하지 않는 롤은 고를 수 없습니다.";
export const MENU_NOT_FOUND_MESSAGE = "대메뉴를 찾을 수 없습니다. 다시 조회하세요.";
const CHANGED_BY_OTHER = "다른 데이터가 함께 바뀌어 저장하지 않았습니다. 다시 조회한 뒤 저장하세요.";

/** 로그인 사용자의 그룹·롤. 사용자가 지워졌으면 모든 행에 오류를 단다 */
async function myGroup(ctx: SaveCheckContext) {
  const mine = await loadMyGroupForSave(ctx.client, ctx.me.userId);
  if (!mine) {
    const all = [
      ...ctx.deleted.map((d) => ["deleted", d.index, d.key] as const),
      ...ctx.updated.map((u) => ["updated", u.index, u.row.key] as const),
      ...ctx.created.map((c) => ["created", c.index, c.row.key] as const),
    ];
    all.forEach(([s, i, k]) => ctx.push(s, i, k, NOT_LOGGED_IN_USER));
    if (all.length === 0) ctx.push("updated", 0, "", NOT_LOGGED_IN_USER);
  }
  return mine;
}

// ---------- 롤 관리 (SCR-007) ----------

export const roleMstSpec: CodeTableSpec<RoleMst> = {
  table: "role_mst",
  keyCol: "role_cd",
  nameCol: "role_nm",
  keyField: "roleCd",
  nameField: "roleNm",
  labels: { keyLabel: "롤코드", nameLabel: "롤명", hasSortOrder: true },
  // 레벨은 숫자 또는 null(빈 칸)만 받고, 범위는 check 에서 화면과 같은 문구로 알린다
  extras: [{ field: "roleLvl", col: "role_lvl", parse: (v) => (v === null || typeof v === "number" ? v : INVALID) }],
  columns: "role_cd, role_nm, role_lvl, sort_ord, use_yn, rmk, reg_dt, upd_dt",
  toApi: (r) => ({
    roleCd: String(r.role_cd),
    roleNm: String(r.role_nm),
    roleLvl: Number(r.role_lvl),
    sortOrd: Number(r.sort_ord),
    useYn: Boolean(r.use_yn),
    rmk: (r.rmk as string | null) ?? "",
    regDt: iso(r.reg_dt),
    updDt: iso(r.upd_dt),
  }),
  fkMessage: ROLE_IN_USE,
  /**
   * - 레벨 1~9 정수
   * - 삭제 제한: 그룹이 쓰고 있는 롤 (D-028)
   * - 본인 보호: 본인 그룹의 롤은 삭제·레벨 변경·미사용 불가 (D-028, D-029)
   */
  async check(ctx) {
    const mine = await myGroup(ctx);
    const myRoleCd = mine?.roleCd ?? null;

    for (const { index, row } of [...ctx.created, ...ctx.updated]) {
      const section = ctx.created.some((c) => c.row === row) ? "created" : "updated";
      const issue = roleLvlIssue(row.extra.roleLvl);
      if (issue) ctx.push(section, index, row.key, issue);
    }
    for (const { index, row } of ctx.updated) {
      if (row.key !== myRoleCd) continue;
      const saved = ctx.existing.get(row.key);
      if (saved && Number(saved.role_lvl) !== row.extra.roleLvl) ctx.push("updated", index, row.key, SELF_ROLE_LVL_CHANGE);
      if (!row.useYn) ctx.push("updated", index, row.key, SELF_ROLE_UNUSED);
    }

    if (ctx.deleted.length > 0) {
      const used = new Set(
        (
          await ctx.client.query<{ k: string }>(
            "SELECT role_cd AS k FROM user_grp WHERE role_cd = ANY($1) FOR SHARE",
            [ctx.deleted.map((d) => d.key)],
          )
        ).rows.map((r) => r.k),
      );
      for (const { index, key } of ctx.deleted) {
        if (key === myRoleCd) ctx.push("deleted", index, key, ROLE_IS_MINE);
        else if (used.has(key)) ctx.push("deleted", index, key, ROLE_IN_USE);
      }
    }
  },
};

// ---------- 그룹 관리 위 grid (SCR-006) ----------

export const userGrpSpec: CodeTableSpec<UserGrp> = {
  table: "user_grp",
  keyCol: "grp_cd",
  nameCol: "grp_nm",
  keyField: "grpCd",
  nameField: "grpNm",
  labels: { keyLabel: "그룹코드", nameLabel: "그룹명", hasSortOrder: true },
  extras: [{ field: "roleCd", col: "role_cd", parse: parseText }],
  columns: "grp_cd, grp_nm, role_cd, sort_ord, use_yn, rmk, reg_dt, upd_dt",
  toApi: (r) => ({
    grpCd: String(r.grp_cd),
    grpNm: String(r.grp_nm),
    roleCd: String(r.role_cd),
    sortOrd: Number(r.sort_ord),
    useYn: Boolean(r.use_yn),
    rmk: (r.rmk as string | null) ?? "",
    regDt: iso(r.reg_dt),
    updDt: iso(r.upd_dt),
  }),
  fkMessage: CHANGED_BY_OTHER,
  /**
   * - 롤: 필수, 저장된 롤. 새로 고르는 롤은 "사용"인 롤만 (화면의 선택 목록과 같음)
   * - 삭제 제한: 본인 그룹, 기본 그룹(DEFAULT), 소속 사용자가 있는 그룹 (D-028)
   * - 본인 보호: 본인 그룹은 롤 변경·미사용 불가 (D-028, D-029)
   * 그룹을 삭제하면 그 그룹의 화면 권한도 지워진다 (FK ON DELETE CASCADE)
   */
  async check(ctx) {
    const mine = await myGroup(ctx);
    const myGrpCd = mine?.grpCd ?? null;

    const rows = [
      ...ctx.created.map((c) => ({ section: "created" as const, ...c })),
      ...ctx.updated.map((u) => ({ section: "updated" as const, ...u })),
    ];
    const roleCds = [...new Set(rows.map((r) => String(r.row.extra.roleCd)).filter(Boolean))];
    const roles = new Map(
      (
        await ctx.client.query<{ role_cd: string; use_yn: boolean }>(
          "SELECT role_cd, use_yn FROM role_mst WHERE role_cd = ANY($1) FOR SHARE",
          [roleCds],
        )
      ).rows.map((r) => [r.role_cd, r.use_yn]),
    );
    for (const { section, index, row } of rows) {
      const roleCd = String(row.extra.roleCd);
      const saved = section === "updated" ? ctx.existing.get(row.key) : undefined;
      if (!roleCd) ctx.push(section, index, row.key, ROLE_REQUIRED);
      else if (!roles.has(roleCd)) ctx.push(section, index, row.key, ROLE_NOT_FOUND);
      else if (!roles.get(roleCd) && (!saved || saved.role_cd !== roleCd))
        ctx.push(section, index, row.key, ROLE_UNUSED_PICK);

      if (section === "updated" && row.key === myGrpCd) {
        if (saved && saved.role_cd !== roleCd) ctx.push(section, index, row.key, SELF_GRP_ROLE_CHANGE);
        if (!row.useYn) ctx.push(section, index, row.key, SELF_GRP_UNUSED);
      }
    }

    if (ctx.deleted.length > 0) {
      const withUsers = new Set(
        (
          await ctx.client.query<{ k: string }>(
            "SELECT grp_cd AS k FROM user_mst WHERE grp_cd = ANY($1) FOR SHARE",
            [ctx.deleted.map((d) => d.key)],
          )
        ).rows.map((r) => r.k),
      );
      for (const { index, key } of ctx.deleted) {
        if (key === myGrpCd) ctx.push("deleted", index, key, GRP_IS_MINE);
        else if (key === DEFAULT_GRP_CD) ctx.push("deleted", index, key, GRP_IS_DEFAULT);
        else if (withUsers.has(key)) ctx.push("deleted", index, key, GRP_HAS_USERS);
      }
    }
  },
};

// ---------- 메뉴 관리 (SCR-008) ----------

/** 핵심 화면(그룹 관리·메뉴 관리) 소메뉴가 있는 대메뉴 */
async function menusWithCoreDtl(ctx: SaveCheckContext): Promise<Set<string>> {
  const { rows } = await ctx.client.query<{ k: string }>(
    "SELECT DISTINCT menu_cd AS k FROM menu_dtl WHERE menu_url = ANY($1)",
    [CORE_MENU_URLS],
  );
  return new Set(rows.map((r) => r.k));
}

export const menuMstSpec: CodeTableSpec<MenuMst> = {
  table: "menu_mst",
  keyCol: "menu_cd",
  nameCol: "menu_nm",
  keyField: "menuCd",
  nameField: "menuNm",
  labels: { keyLabel: "메뉴코드", nameLabel: "대메뉴명", hasSortOrder: true },
  hasRmk: false,
  columns: "menu_cd, menu_nm, sort_ord, use_yn, reg_dt, upd_dt",
  toApi: (r) => ({
    menuCd: String(r.menu_cd),
    menuNm: String(r.menu_nm),
    sortOrd: Number(r.sort_ord),
    useYn: Boolean(r.use_yn),
    regDt: iso(r.reg_dt),
    updDt: iso(r.upd_dt),
  }),
  fkMessage: MENU_HAS_DTL,
  /**
   * - 삭제 제한: 소메뉴가 있는 대메뉴 (DB 제약 ON DELETE RESTRICT 와 함께)
   * - 핵심 화면 보호: 그룹 관리·메뉴 관리 소메뉴가 속한 대메뉴는 미사용 불가 (D-029)
   */
  async check(ctx) {
    const core = await menusWithCoreDtl(ctx);
    for (const { index, row } of ctx.updated) {
      if (!row.useYn && core.has(row.key)) ctx.push("updated", index, row.key, CORE_MST_UNUSED);
    }
    if (ctx.deleted.length > 0) {
      const withDtl = new Set(
        (
          await ctx.client.query<{ k: string }>(
            "SELECT DISTINCT menu_cd AS k FROM menu_dtl WHERE menu_cd = ANY($1)",
            [ctx.deleted.map((d) => d.key)],
          )
        ).rows.map((r) => r.k),
      );
      for (const { index, key } of ctx.deleted) {
        if (withDtl.has(key)) ctx.push("deleted", index, key, MENU_HAS_DTL);
      }
    }
  },
};

export const menuDtlSpec: CodeTableSpec<MenuDtl> = {
  table: "menu_dtl",
  keyCol: "menu_dtl_cd",
  nameCol: "menu_dtl_nm",
  keyField: "menuDtlCd",
  nameField: "menuDtlNm",
  labels: { keyLabel: "소메뉴코드", nameLabel: "소메뉴명", hasSortOrder: true },
  hasRmk: false,
  extras: [{ field: "menuUrl", col: "menu_url", parse: parseText }],
  columns: "menu_cd, menu_dtl_cd, menu_dtl_nm, menu_url, sort_ord, use_yn, reg_dt, upd_dt",
  toApi: (r) => ({
    menuCd: String(r.menu_cd),
    menuDtlCd: String(r.menu_dtl_cd),
    menuDtlNm: String(r.menu_dtl_nm),
    menuUrl: String(r.menu_url),
    sortOrd: Number(r.sort_ord),
    useYn: Boolean(r.use_yn),
    regDt: iso(r.reg_dt),
    updDt: iso(r.upd_dt),
  }),
  fkMessage: MENU_NOT_FOUND_MESSAGE,
  uniqueMessage: "소메뉴코드 또는 경로(URL)가 중복되어 저장하지 않았습니다. 다시 조회한 뒤 저장하세요.",
  /**
   * - 경로(URL): 필수, "/" 로 시작, 최대 200자, 전체 소메뉴에서 중복 불가
   * - 핵심 화면 보호: 그룹 관리·메뉴 관리 소메뉴는 삭제·경로 변경·미사용 불가 (D-029). 저장된 경로로 판단한다
   * 소메뉴를 삭제하면 그 소메뉴의 화면 권한도 지워진다 (FK ON DELETE CASCADE)
   */
  async check(ctx) {
    const isCore = (key: string) => {
      const saved = ctx.existing.get(key);
      return !!saved && CORE_MENU_URLS.includes(String(saved.menu_url));
    };

    for (const { index, key } of ctx.deleted) {
      if (isCore(key)) ctx.push("deleted", index, key, CORE_DTL_DELETE);
    }
    for (const { index, row } of ctx.updated) {
      if (!isCore(row.key)) continue;
      if (row.extra.menuUrl !== ctx.existing.get(row.key)?.menu_url)
        ctx.push("updated", index, row.key, CORE_DTL_URL);
      if (!row.useYn) ctx.push("updated", index, row.key, CORE_DTL_UNUSED);
    }

    // 저장 후의 경로: 다른 대메뉴의 소메뉴 + 이 대메뉴에서 지우지 않는 소메뉴(수정하면 새 경로) + 신규
    const { rows: others } = await ctx.client.query<{ menu_url: string }>(
      "SELECT menu_url FROM menu_dtl WHERE menu_cd <> $1",
      [ctx.scopeValue ?? ""],
    );
    const deletedKeys = new Set(ctx.deleted.map((d) => d.key));
    const updatedByKey = new Map(ctx.updated.map((u) => [u.row.key, String(u.row.extra.menuUrl)]));
    const urlCount = new Map<string, number>();
    const add = (u: string) => urlCount.set(u, (urlCount.get(u) ?? 0) + 1);
    others.forEach((r) => add(r.menu_url));
    for (const [key, saved] of ctx.existing) {
      if (deletedKeys.has(key)) continue;
      add(updatedByKey.get(key) ?? String(saved.menu_url));
    }
    ctx.created.forEach((c) => add(String(c.row.extra.menuUrl)));

    const rows = [
      ...ctx.created.map((c) => ({ section: "created" as const, ...c })),
      ...ctx.updated.map((u) => ({ section: "updated" as const, ...u })),
    ];
    for (const { section, index, row } of rows) {
      const url = String(row.extra.menuUrl);
      const issues = menuUrlIssues(url);
      if (url && (urlCount.get(url) ?? 0) > 1) issues.push(menuUrlDuplicated(url));
      issues.forEach((m) => ctx.push(section, index, row.key, m));
    }
  },
};

/** 소메뉴 저장 범위: 대메뉴 아래 */
export function menuScope(menuCd: string): SaveScope {
  return {
    col: "menu_cd",
    value: menuCd,
    parentTable: "menu_mst",
    parentCol: "menu_cd",
    notFoundMessage: MENU_NOT_FOUND_MESSAGE,
  };
}
