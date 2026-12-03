"use client";

/**
 * 화면 권한 판단 (screen-design.md 2·3·4장, tech-design.md 3장 권한, D-027).
 * 권한 판단은 getScreenPermission 한 곳에서만 하고, 좌측 메뉴·첫 화면 이동·각 화면의 버튼과 편집 여부가 모두 이것을 쓴다.
 * 메모리 저장소의 값을 그때그때 읽으므로 관리 화면에서 저장하면 메뉴와 권한이 바로 바뀐다.
 */

import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { useMockStore } from "./MockStore";
import type { MenuDtl, MenuMst, MenuUserRole, RoleMst, UserGrp, UserMst } from "./types";

/** 최고 레벨 (D-025). 이 레벨 롤의 그룹은 화면 권한과 관계없이 모든 화면을 조회·저장한다 (R-026) */
export const TOP_ROLE_LEVEL = 9;

/** 메뉴 관리 화면 경로. 메뉴를 되살릴 수 있게 메뉴 "미사용" 규칙에서 뺀다 (tech-design.md 3장) */
export const MENU_ADMIN_URL = "/menus";

/**
 * 핵심 화면 경로 (D-029): 그룹 관리·메뉴 관리. 이 두 화면을 잃으면 권한과 메뉴를 되살릴 수 없으므로
 * 소메뉴 삭제·경로 변경·미사용과, 속한 대메뉴의 미사용을 막는다 (SCR-008)
 */
export const CORE_MENU_URLS = ["/groups", MENU_ADMIN_URL];

/** 권한과 관계없이 모든 사용자가 쓰는 화면 (메뉴가 아님): 첫 화면 이동용 루트, 비밀번호 변경 */
export const NON_MENU_PATHS = ["/", "/account/password"];

export interface ScreenPermission {
  read: boolean;
  save: boolean;
}

export interface PermissionData {
  roles: RoleMst[];
  groups: UserGrp[];
  menuMst: MenuMst[];
  menuDtl: MenuDtl[];
  menuUserRole: MenuUserRole[];
}

const NONE: ScreenPermission = { read: false, save: false };
const ALL: ScreenPermission = { read: true, save: true };

function bySortOrd<T extends { sortOrd: number | null }>(key: (x: T) => string) {
  return (a: T, b: T) => (a.sortOrd ?? 0) - (b.sortOrd ?? 0) || key(a).localeCompare(key(b));
}

/** 그룹의 롤 (그룹·롤이 "미사용"이거나 없으면 null) */
export function getActiveRoleOfGroup(
  data: PermissionData,
  grpCd: string | undefined,
): RoleMst | null {
  const grp = data.groups.find((g) => g.grpCd === grpCd);
  if (!grp || !grp.useYn) return null;
  const role = data.roles.find((r) => r.roleCd === grp.roleCd);
  if (!role || !role.useYn) return null;
  return role;
}

/**
 * 사용자의 화면 권한.
 * 사용자 → 그룹 → 롤 → 레벨 순으로 찾는다.
 * - 그룹이나 롤이 "미사용"이면 권한 없음
 * - 소메뉴·대메뉴가 "미사용"이면 아무도 못 씀(최고 레벨 포함). 단 메뉴 관리 화면은 제외
 * - 최고 레벨이면 조회·저장 모두
 * - 아니면 menu_user_role. 행이 없으면 없음, 저장은 조회가 있을 때만
 * - 소메뉴에 등록되지 않은 경로는 권한 없음
 */
export function getScreenPermission(
  data: PermissionData,
  user: UserMst | null,
  url: string,
): ScreenPermission {
  if (!user) return NONE;
  const dtl = data.menuDtl.find((d) => d.menuUrl === url);
  if (!dtl) return NONE;
  if (url !== MENU_ADMIN_URL) {
    const mst = data.menuMst.find((m) => m.menuCd === dtl.menuCd);
    if (!dtl.useYn || !mst || !mst.useYn) return NONE;
  }
  const role = getActiveRoleOfGroup(data, user.grpCd);
  if (!role) return NONE;
  if (role.roleLvl === TOP_ROLE_LEVEL) return ALL;
  const p = data.menuUserRole.find(
    (r) => r.grpCd === user.grpCd && r.menuCd === dtl.menuCd && r.menuDtlCd === dtl.menuDtlCd,
  );
  if (!p || !p.readYn) return NONE;
  return { read: true, save: p.saveYn };
}

export interface MenuTreeItem {
  mst: MenuMst;
  items: MenuDtl[];
}

/**
 * 좌측 메뉴 (screen-design.md 3장): "사용" 대메뉴·소메뉴를 정렬순서대로,
 * 조회 권한이 있는 소메뉴만. 표시할 소메뉴가 없는 대메뉴는 뺀다.
 */
export function getMenuTree(data: PermissionData, user: UserMst | null): MenuTreeItem[] {
  return data.menuMst
    .filter((m) => m.useYn)
    .sort(bySortOrd((m) => m.menuCd))
    .map((mst) => ({
      mst,
      items: data.menuDtl
        .filter((d) => d.menuCd === mst.menuCd && d.useYn)
        .sort(bySortOrd((d) => d.menuDtlCd))
        .filter((d) => getScreenPermission(data, user, d.menuUrl).read),
    }))
    .filter((t) => t.items.length > 0);
}

function usePermissionData(): PermissionData {
  const { roles, groups, menuMst, menuDtl, menuUserRole } = useMockStore();
  return useMemo(
    () => ({ roles, groups, menuMst, menuDtl, menuUserRole }),
    [roles, groups, menuMst, menuDtl, menuUserRole],
  );
}

/** 지금 화면(주소)에 대한 로그인 사용자의 권한 */
export function useScreenPermission(): ScreenPermission {
  const pathname = usePathname();
  const data = usePermissionData();
  const { currentUser } = useMockStore();
  return useMemo(
    () => getScreenPermission(data, currentUser, pathname),
    [data, currentUser, pathname],
  );
}

/**
 * 로그인 사용자의 좌측 메뉴와 첫 허용 화면.
 * firstPath: 조회 권한이 있는 첫 번째 화면 (대메뉴 정렬순서 → 소메뉴 정렬순서). 없으면 null
 */
export function useMenuTree(): { tree: MenuTreeItem[]; firstPath: string | null } {
  const data = usePermissionData();
  const { currentUser } = useMockStore();
  return useMemo(() => {
    const tree = getMenuTree(data, currentUser);
    return { tree, firstPath: tree[0]?.items[0]?.menuUrl ?? null };
  }, [data, currentUser]);
}
