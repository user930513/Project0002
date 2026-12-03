"use client";

/**
 * 목업용 메모리 저장소.
 * DB 대신 React state 에 가짜 데이터를 둔다. 새로고침하면 처음 데이터로 돌아가고 로그인도 풀린다.
 */

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import {
  initialCodeDetails,
  initialCodeGroups,
  initialCommonCodes,
  initialUsers,
} from "./mockData";
import type { CodeDetail, CodeGroup, CommonCode, User } from "./types";

interface MockStoreValue {
  users: User[];
  currentUser: User | null;
  commonCodes: CommonCode[];
  codeGroups: CodeGroup[];
  codeDetails: CodeDetail[];
  /** 로그인 흉내: 형식 검증을 통과하면 가짜 사용자로 로그인한다 */
  login: () => void;
  logout: () => void;
  /** 이메일 중복이면 false */
  signup: (input: { name: string; email: string; password: string }) => boolean;
  /** 현재 비밀번호가 틀리면 false */
  changePassword: (currentPassword: string, newPassword: string) => boolean;
  setCommonCodes: (next: CommonCode[]) => void;
  setCodeGroups: (next: CodeGroup[]) => void;
  setCodeDetails: (next: CodeDetail[]) => void;
}

const MockStoreContext = createContext<MockStoreValue | null>(null);

export function MockStoreProvider({ children }: { children: React.ReactNode }) {
  const [users, setUsers] = useState<User[]>(initialUsers);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [commonCodes, setCommonCodes] = useState<CommonCode[]>(initialCommonCodes);
  const [codeGroups, setCodeGroups] = useState<CodeGroup[]>(initialCodeGroups);
  const [codeDetails, setCodeDetails] = useState<CodeDetail[]>(initialCodeDetails);

  const currentUser = users.find((u) => u.id === currentUserId) ?? null;

  const login = useCallback(() => setCurrentUserId(initialUsers[0].id), []);
  const logout = useCallback(() => setCurrentUserId(null), []);

  const signup = useCallback(
    (input: { name: string; email: string; password: string }) => {
      const email = input.email.trim().toLowerCase();
      if (users.some((u) => u.email.toLowerCase() === email)) return false;
      const now = new Date().toISOString();
      const nextId = Math.max(0, ...users.map((u) => u.id)) + 1;
      setUsers([
        ...users,
        {
          id: nextId,
          email,
          password: input.password,
          name: input.name.trim(),
          role: "USER",
          createdAt: now,
          updatedAt: now,
        },
      ]);
      return true;
    },
    [users],
  );

  const changePassword = useCallback(
    (currentPassword: string, newPassword: string) => {
      if (!currentUser || currentUser.password !== currentPassword) return false;
      const now = new Date().toISOString();
      setUsers(
        users.map((u) =>
          u.id === currentUser.id ? { ...u, password: newPassword, updatedAt: now } : u,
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
      commonCodes,
      codeGroups,
      codeDetails,
      login,
      logout,
      signup,
      changePassword,
      setCommonCodes,
      setCodeGroups,
      setCodeDetails,
    }),
    [users, currentUser, commonCodes, codeGroups, codeDetails, login, logout, signup, changePassword],
  );

  return <MockStoreContext.Provider value={value}>{children}</MockStoreContext.Provider>;
}

export function useMockStore(): MockStoreValue {
  const ctx = useContext(MockStoreContext);
  if (!ctx) throw new Error("MockStoreProvider 안에서만 사용할 수 있습니다.");
  return ctx;
}
