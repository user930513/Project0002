"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import styles from "./AppShell.module.css";
import { apiRequest, setUnauthorizedHandler } from "@/lib/api";
import type { CurrentUser } from "@/lib/types";

const MENUS = [
  { href: "/common-codes", label: "공통코드 관리" },
  { href: "/code-groups", label: "코드그룹 관리" },
];

const UNSAVED_MOVE_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 이동할까요?";

/** 화면(본문)이 "저장하지 않은 변경이 있음"을 공통 레이아웃에 알리는 통로 */
const UnsavedChangesContext = createContext<(hasChanges: boolean) => void>(() => {});

/**
 * 저장하지 않은 변경이 있는 동안 메뉴·헤더 링크 이동과 로그아웃 전에 확인하도록 알린다
 * (screen-design.md 5장 6번, D-014). 화면이 사라지면 변경 없음으로 되돌린다.
 */
export function useUnsavedChangesGuard(hasChanges: boolean) {
  const setHasChanges = useContext(UnsavedChangesContext);
  useEffect(() => {
    setHasChanges(hasChanges);
  }, [setHasChanges, hasChanges]);
  useEffect(() => () => setHasChanges(false), [setHasChanges]);
}

/** 공통 레이아웃: 상단 헤더 + 좌측 메뉴 (screen-design.md 3장) */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const hasChangesRef = useRef(false);
  const setHasChanges = useCallback((v: boolean) => {
    hasChangesRef.current = v;
  }, []);

  /** 이동해도 되면 true. 저장하지 않은 변경이 있으면 확인 창을 띄운다. */
  const confirmLeave = useCallback(
    () => !hasChangesRef.current || window.confirm(UNSAVED_MOVE_CONFIRM),
    [],
  );

  /**
   * 링크 클릭을 캡처 단계에서 가로챈다. 취소하면 링크의 이동 처리까지 가지 않도록 막는다.
   * 현재 화면으로 가는 링크(같은 메뉴 다시 누르기)는 확인하지 않고 기존 동작대로 둔다.
   */
  const guardLink = useCallback(
    (href: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
      if (href === pathname) return;
      if (!confirmLeave()) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    [pathname, confirmLeave],
  );

  // 화면의 API 호출이 401(로그인 만료 등)을 받으면 /login 으로 보낸다
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setCurrentUser(null);
      router.replace("/login");
    });
    return () => setUnauthorizedHandler(null);
  }, [router]);

  // 현재 사용자를 가져온다. 로그인하지 않았으면(401) /login 으로 보낸다.
  // (화면 요청 자체는 proxy.ts 가 먼저 /login 으로 보낸다)
  useEffect(() => {
    let cancelled = false;
    apiRequest<CurrentUser>("/api/auth/me", { redirectOn401: false })
      .then((u) => {
        if (!cancelled) setCurrentUser(u);
      })
      .catch(() => {
        if (!cancelled) router.replace("/login");
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (!currentUser) return null;

  async function handleLogout() {
    if (!confirmLeave()) return;
    try {
      await apiRequest("/api/auth/logout", { method: "POST", redirectOn401: false });
    } catch {
      // 로그아웃 요청이 실패해도 로그인 화면으로 보낸다
    }
    // 화면 상태는 다시 로그인해도 남을 수 있으므로(Next.js Activity) 이전 사용자를 지운다
    setCurrentUser(null);
    router.push("/login");
  }

  const roleLabel = currentUser.role === "ADMIN" ? "관리자" : "일반";

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link
          href="/common-codes"
          className={styles.systemName}
          onClickCapture={guardLink("/common-codes")}
        >
          기본 템플릿
        </Link>
        <div className={styles.userArea}>
          <span className={styles.userName}>
            {currentUser.name}({roleLabel})
          </span>
          <Link
            href="/account/password"
            className={styles.headerButton}
            onClickCapture={guardLink("/account/password")}
          >
            비밀번호 변경
          </Link>
          <button type="button" className={styles.headerButton} onClick={handleLogout}>
            로그아웃
          </button>
        </div>
      </header>
      <div className={styles.body}>
        <nav className={styles.sidebar} aria-label="메뉴">
          <ul className={styles.menu}>
            {MENUS.map((m) => (
              <li key={m.href}>
                <Link
                  href={m.href}
                  className={pathname === m.href ? styles.menuLinkActive : styles.menuLink}
                  aria-current={pathname === m.href ? "page" : undefined}
                  onClickCapture={guardLink(m.href)}
                >
                  {m.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <main className={styles.content}>
          <UnsavedChangesContext.Provider value={setHasChanges}>{children}</UnsavedChangesContext.Provider>
        </main>
      </div>
    </div>
  );
}
