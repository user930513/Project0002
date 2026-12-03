"use client";

/**
 * 목업용 메모리 저장소.
 * DB 대신 React state 에 가짜 데이터를 둔다. 새로고침하면 처음 데이터로 돌아가고 로그인도 풀린다.
 */

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import {
  ADMIN_USER_ID,
  DEFAULT_GRP_CD,
  initialCdDtl,
  initialCdMst,
  initialGroups,
  initialMenuDtl,
  initialMenuMst,
  initialMenuUserRole,
  initialRoles,
  initialUsers,
} from "./mockData";
import type {
  CdDtl,
  CdMst,
  MenuDtl,
  MenuMst,
  MenuUserRole,
  RoleMst,
  UserGrp,
  UserMst,
} from "./types";

interface MockStoreValue {
  users: UserMst[];
  currentUser: UserMst | null;
  cdMst: CdMst[];
  cdDtl: CdDtl[];
  roles: RoleMst[];
  groups: UserGrp[];
  menuMst: MenuMst[];
  menuDtl: MenuDtl[];
  menuUserRole: MenuUserRole[];
  /**
   * 로그인 흉내 (형식 검증은 화면에서 한다).
   * - 가짜 사용자 또는 회원가입한 사용자의 이메일이면 그 사용자로 로그인한다 (그룹별 화면 확인용, T-006).
   * - 그 밖의 이메일이면 관리자 홍길동으로 로그인한다.
   * 로그인할 사용자가 (삭제되어) 없으면 false.
   */
  login: (email: string) => boolean;
  logout: () => void;
  /** 이메일 중복이면 false */
  signup: (input: { name: string; email: string; password: string }) => boolean;
  /** 현재 비밀번호가 틀리면 false */
  changePassword: (currentPassword: string, newPassword: string) => boolean;
  setUsers: (next: UserMst[]) => void;
  setCdMst: (next: CdMst[]) => void;
  setCdDtl: (next: CdDtl[]) => void;
  setRoles: (next: RoleMst[]) => void;
  setGroups: (next: UserGrp[]) => void;
  setMenuMst: (next: MenuMst[]) => void;
  setMenuDtl: (next: MenuDtl[]) => void;
  setMenuUserRole: (next: MenuUserRole[]) => void;
}

const MockStoreContext = createContext<MockStoreValue | null>(null);

export function MockStoreProvider({ children }: { children: React.ReactNode }) {
  const [users, setUsers] = useState<UserMst[]>(initialUsers);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [cdMst, setCdMst] = useState<CdMst[]>(initialCdMst);
  const [cdDtl, setCdDtl] = useState<CdDtl[]>(initialCdDtl);
  const [roles, setRoles] = useState<RoleMst[]>(initialRoles);
  const [groups, setGroups] = useState<UserGrp[]>(initialGroups);
  const [menuMst, setMenuMst] = useState<MenuMst[]>(initialMenuMst);
  const [menuDtl, setMenuDtl] = useState<MenuDtl[]>(initialMenuDtl);
  const [menuUserRole, setMenuUserRole] = useState<MenuUserRole[]>(initialMenuUserRole);

  const currentUser = users.find((u) => u.userId === currentUserId) ?? null;

  const login = useCallback(
    (email: string) => {
      const e = email.trim().toLowerCase();
      const known = users.find((u) => u.email.toLowerCase() === e);
      const target = known ?? users.find((u) => u.userId === ADMIN_USER_ID);
      if (!target) return false;
      setCurrentUserId(target.userId);
      return true;
    },
    [users],
  );
  const logout = useCallback(() => setCurrentUserId(null), []);

  const signup = useCallback(
    (input: { name: string; email: string; password: string }) => {
      const email = input.email.trim().toLowerCase();
      if (users.some((u) => u.email.toLowerCase() === email)) return false;
      const now = new Date().toISOString();
      const nextId = Math.max(0, ...users.map((u) => u.userId)) + 1;
      setUsers([
        ...users,
        {
          userId: nextId,
          email,
          pwd: input.password,
          userNm: input.name.trim(),
          grpCd: DEFAULT_GRP_CD,
          regDt: now,
          updDt: now,
        },
      ]);
      return true;
    },
    [users],
  );

  const changePassword = useCallback(
    (currentPassword: string, newPassword: string) => {
      if (!currentUser || currentUser.pwd !== currentPassword) return false;
      const now = new Date().toISOString();
      setUsers(
        users.map((u) =>
          u.userId === currentUser.userId ? { ...u, pwd: newPassword, updDt: now } : u,
        ),
      );
      return true;
    },
    [currentUser, users],
  );

  const value = useMemo<MockStoreValue>(
    () => ({
      users,
      currentUser,
      cdMst,
      cdDtl,
      roles,
      groups,
      menuMst,
      menuDtl,
      menuUserRole,
      login,
      logout,
      signup,
      changePassword,
      setUsers,
      setCdMst,
      setCdDtl,
      setRoles,
      setGroups,
      setMenuMst,
      setMenuDtl,
      setMenuUserRole,
    }),
    [
      users,
      currentUser,
      cdMst,
      cdDtl,
      roles,
      groups,
      menuMst,
      menuDtl,
      menuUserRole,
      login,
      logout,
      signup,
      changePassword,
    ],
  );

  return <MockStoreContext.Provider value={value}>{children}</MockStoreContext.Provider>;
}

export function useMockStore(): MockStoreValue {
  const ctx = useContext(MockStoreContext);
  if (!ctx) throw new Error("MockStoreProvider 안에서만 사용할 수 있습니다.");
  return ctx;
}
