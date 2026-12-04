"use client";

/**
 * 목업용 메모리 저장소.
 * DB 대신 React state 에 가짜 데이터를 둔다. 새로고침하면 처음 데이터로 돌아가고 로그인도 풀린다.
 */

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import {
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
import { getLoginFailLimit } from "./sysConfig";

/** 로그인 결과: 성공 / 실패(아이디·비밀번호 구분 없음) / 잠김 (SCR-001) */
export type LoginResult = "ok" | "fail" | "locked";

/** 회원가입 결과: 중복 항목 (둘 다 false 면 가입됨) */
export interface SignupResult {
  dupLoginId: boolean;
  dupEmail: boolean;
}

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
   * 로그인 (필수 입력 검증은 화면에서 한다). screen-design.md SCR-001, tech-design.md 3장.
   * - 아이디는 앞뒤 공백을 없애고 소문자로 바꿔 찾는다. 없는 아이디는 "fail"
   * - 잠긴 계정은 비밀번호가 맞아도 "locked", 실패 횟수를 더 올리지 않는다
   * - 비밀번호가 맞으면 실패 횟수를 0으로 되돌리고 로그인한다
   * - 틀리면 실패 횟수를 1 올리고, 허용 횟수(SYS_CONFIG/LOGIN_FAIL_LIMIT)에 이르면 잠그고 "locked"
   * - 로그인 시도로 바뀌는 실패 횟수·잠금은 수정일시(updDt)를 바꾸지 않는다 (D-034)
   */
  login: (loginId: string, password: string) => LoginResult;
  logout: () => void;
  /** 아이디 중복·이메일 중복(대소문자 무시)을 검사하고 기본 그룹으로 추가한다. 형식 검증은 화면에서 한다 */
  signup: (input: {
    loginId: string;
    name: string;
    email: string;
    password: string;
  }) => SignupResult;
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
    (loginId: string, password: string): LoginResult => {
      const id = loginId.trim().toLowerCase();
      const target = users.find((u) => u.loginId === id);
      if (!target) return "fail";
      if (target.lockYn) return "locked";
      if (target.pwd === password) {
        setUsers(users.map((u) => (u.userId === target.userId ? { ...u, loginFailCnt: 0 } : u)));
        setCurrentUserId(target.userId);
        return "ok";
      }
      const loginFailCnt = target.loginFailCnt + 1;
      const lockYn = loginFailCnt >= getLoginFailLimit(cdMst, cdDtl);
      setUsers(users.map((u) => (u.userId === target.userId ? { ...u, loginFailCnt, lockYn } : u)));
      return lockYn ? "locked" : "fail";
    },
    [users, cdMst, cdDtl],
  );
  const logout = useCallback(() => setCurrentUserId(null), []);

  const signup = useCallback(
    (input: { loginId: string; name: string; email: string; password: string }): SignupResult => {
      const loginId = input.loginId.trim();
      const email = input.email.trim().toLowerCase() || null;
      const result: SignupResult = {
        dupLoginId: users.some((u) => u.loginId === loginId),
        dupEmail: !!email && users.some((u) => u.email?.toLowerCase() === email),
      };
      if (result.dupLoginId || result.dupEmail) return result;
      const now = new Date().toISOString();
      const nextId = Math.max(0, ...users.map((u) => u.userId)) + 1;
      setUsers([
        ...users,
        {
          userId: nextId,
          loginId,
          email,
          loginFailCnt: 0,
          lockYn: false,
          pwdChgDt: now,
          pwd: input.password,
          userNm: input.name.trim(),
          grpCd: DEFAULT_GRP_CD,
          regDt: now,
          updDt: now,
        },
      ]);
      return result;
    },
    [users],
  );

  const changePassword = useCallback(
    (currentPassword: string, newPassword: string) => {
      if (!currentUser || currentUser.pwd !== currentPassword) return false;
      const now = new Date().toISOString();
      setUsers(
        users.map((u) =>
          // 비밀번호 변경일시를 지금으로 기록한다. 변경 주기 안내가 사라진다 (R-029)
          u.userId === currentUser.userId
            ? { ...u, pwd: newPassword, pwdChgDt: now, updDt: now }
            : u,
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
