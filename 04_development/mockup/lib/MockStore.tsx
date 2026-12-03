"use client";

/**
 * 목업용 메모리 저장소.
 * DB 대신 React state 에 가짜 데이터를 둔다. 새로고침하면 처음 데이터로 돌아가고 로그인도 풀린다.
 */

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { ADMIN_USER_ID, initialCdDtl, initialCdMst, initialUsers } from "./mockData";
import type { CdDtl, CdMst, UserMst } from "./types";

interface MockStoreValue {
  users: UserMst[];
  currentUser: UserMst | null;
  cdMst: CdMst[];
  cdDtl: CdDtl[];
  /**
   * 로그인 흉내 (형식 검증은 화면에서 한다).
   * - 회원가입한 계정의 이메일이면 그 계정으로 로그인한다.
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
}

const MockStoreContext = createContext<MockStoreValue | null>(null);

export function MockStoreProvider({ children }: { children: React.ReactNode }) {
  const [users, setUsers] = useState<UserMst[]>(initialUsers);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  /** 이번 목업 실행 중 회원가입으로 만든 사용자 */
  const [signedUpIds, setSignedUpIds] = useState<Set<number>>(new Set());
  const [cdMst, setCdMst] = useState<CdMst[]>(initialCdMst);
  const [cdDtl, setCdDtl] = useState<CdDtl[]>(initialCdDtl);

  const currentUser = users.find((u) => u.userId === currentUserId) ?? null;

  const login = useCallback(
    (email: string) => {
      const e = email.trim().toLowerCase();
      const signedUp = users.find((u) => signedUpIds.has(u.userId) && u.email.toLowerCase() === e);
      const target = signedUp ?? users.find((u) => u.userId === ADMIN_USER_ID);
      if (!target) return false;
      setCurrentUserId(target.userId);
      return true;
    },
    [users, signedUpIds],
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
          roleCd: "USER",
          regDt: now,
          updDt: now,
        },
      ]);
      setSignedUpIds((prev) => new Set(prev).add(nextId));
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
      login,
      logout,
      signup,
      changePassword,
      setUsers,
      setCdMst,
      setCdDtl,
    }),
    [users, currentUser, cdMst, cdDtl, login, logout, signup, changePassword],
  );

  return <MockStoreContext.Provider value={value}>{children}</MockStoreContext.Provider>;
}

export function useMockStore(): MockStoreValue {
  const ctx = useContext(MockStoreContext);
  if (!ctx) throw new Error("MockStoreProvider 안에서만 사용할 수 있습니다.");
  return ctx;
}
