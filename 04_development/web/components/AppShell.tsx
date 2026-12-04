"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import styles from "./AppShell.module.css";
import { apiRequest, setForbiddenHandler, setUnauthorizedHandler } from "@/lib/api";
import { NON_MENU_PATHS } from "@/lib/permissionRules";
import type { CurrentUser, MenuTreeItem, MyMenus, ScreenPermission } from "@/lib/types";

const UNSAVED_MOVE_CONFIRM = "저장하지 않은 변경 사항이 있습니다. 이동할까요?";

/** 화면(본문)이 "저장하지 않은 변경이 있음"을 공통 레이아웃에 알리는 통로 */
const UnsavedChangesContext = createContext<(hasChanges: boolean) => void>(() => {});

interface SessionState {
  currentUser: CurrentUser;
  myMenus: MyMenus;
  /** 현재 사용자·메뉴·권한을 DB 에서 다시 읽는다 (관리 화면에서 저장한 뒤 등) */
  refresh: () => Promise<void>;
}

/** 현재 사용자와 메뉴·화면 권한 (GET /api/auth/me, /api/auth/menus). 공통 레이아웃 안의 화면에서 쓴다 */
const SessionContext = createContext<SessionState | null>(null);

const NONE: ScreenPermission = { read: false, save: false };

/** 현재 사용자와 메뉴·화면 권한을 DB 에서 읽는다 */
async function loadSession(): Promise<{ user: CurrentUser; menus: MyMenus }> {
  const [user, menus] = await Promise.all([
    apiRequest<CurrentUser>("/api/auth/me", { redirectOn401: false }),
    apiRequest<MyMenus>("/api/auth/menus", { redirectOn401: false }),
  ]);
  return { user, menus };
}

export function useCurrentUser(): CurrentUser | null {
  return useContext(SessionContext)?.currentUser ?? null;
}

/** 관리 화면에서 저장한 뒤 좌측 메뉴·헤더·권한을 DB 의 현재 값으로 다시 맞춘다 */
export function useRefreshSession(): () => Promise<void> {
  const ctx = useContext(SessionContext);
  return useMemo(() => ctx?.refresh ?? (async () => {}), [ctx]);
}

/** 지금 화면(주소)에 대한 로그인 사용자의 권한. 판단은 서버(lib/server/permission.ts)가 한 결과다 */
export function useScreenPermission(): ScreenPermission {
  const pathname = usePathname();
  const ctx = useContext(SessionContext);
  return ctx?.myMenus.screens[pathname] ?? NONE;
}

/**
 * 로그인 사용자의 좌측 메뉴와 첫 허용 화면.
 * firstPath: 조회 권한이 있는 첫 번째 화면 (대메뉴 정렬순서 → 소메뉴 정렬순서). 없으면 null
 */
export function useMenuTree(): { tree: MenuTreeItem[]; firstPath: string | null } {
  const ctx = useContext(SessionContext);
  const tree = ctx?.myMenus.menus ?? [];
  return { tree, firstPath: tree[0]?.items[0]?.menuUrl ?? null };
}

/**
 * 저장하지 않은 변경이 있는 동안 메뉴·헤더 링크 이동과 로그아웃 전에 확인하도록 알린다
 * (screen-design.md 6장 6번, D-014). 화면이 사라지면 변경 없음으로 되돌린다.
 */
export function useUnsavedChangesGuard(hasChanges: boolean) {
  const setHasChanges = useContext(UnsavedChangesContext);
  useEffect(() => {
    setHasChanges(hasChanges);
  }, [setHasChanges, hasChanges]);
  useEffect(() => () => setHasChanges(false), [setHasChanges]);
}

/**
 * 공통 레이아웃: 상단 헤더 + 좌측 메뉴 (screen-design.md 3장)
 * - 좌측 메뉴는 DB 의 menu_mst / menu_dtl 에서 조회 권한이 있는 것만 그린다 (GET /api/auth/menus)
 * - 조회 권한이 없는 화면에 주소로 들어오면 조회 권한이 있는 첫 번째 화면으로 보낸다 (없으면 "/" 의 안내)
 * - 화면을 옮길 때마다 메뉴·권한을 DB 에서 다시 읽는다. API 도 요청마다 DB 에서 권한을 확인한다(403)
 * - 비밀번호 변경 주기가 지났으면 본문 위에 안내를 표시한다 (R-029)
 */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [myMenus, setMyMenus] = useState<MyMenus | null>(null);
  /** 대메뉴를 눌러 펼침(true)·접음(false)을 바꾼 기록. 기록이 없으면 현재 화면이 속한 대메뉴만 펼친다 */
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const hasChangesRef = useRef(false);
  const setHasChanges = useCallback((v: boolean) => {
    hasChangesRef.current = v;
  }, []);

  const applySession = useCallback(({ user, menus }: { user: CurrentUser; menus: MyMenus }) => {
    setCurrentUser(user);
    setMyMenus(menus);
  }, []);

  // 로그인하지 않았거나(401) 사용자가 지워졌으면 /login 으로 보낸다
  // (화면 요청 자체는 proxy.ts 가 먼저 /login 으로 보낸다)
  const goLogin = useCallback(() => {
    setCurrentUser(null);
    router.replace("/login");
  }, [router]);

  const refresh = useCallback(async () => {
    try {
      applySession(await loadSession());
    } catch {
      goLogin();
    }
  }, [applySession, goLogin]);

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

  // 화면의 API 호출이 401(로그인 만료 등)을 받으면 /login 으로 보내고, 403 이면 메뉴·권한을 다시 읽는다
  useEffect(() => {
    setUnauthorizedHandler(goLogin);
    setForbiddenHandler(() => void refresh());
    return () => {
      setUnauthorizedHandler(null);
      setForbiddenHandler(null);
    };
  }, [goLogin, refresh]);

  // 처음 들어올 때와 화면을 옮길 때마다 현재 사용자·메뉴·권한을 DB 에서 읽는다
  useEffect(() => {
    let cancelled = false;
    loadSession()
      .then((r) => {
        if (!cancelled) applySession(r);
      })
      .catch(() => {
        if (!cancelled) goLogin();
      });
    return () => {
      cancelled = true;
    };
  }, [pathname, applySession, goLogin]);

  const isMenuPath = !NON_MENU_PATHS.includes(pathname);
  const permission = myMenus?.screens[pathname] ?? NONE;
  const firstPath = myMenus?.menus[0]?.items[0]?.menuUrl ?? null;
  const blocked = !!currentUser && !!myMenus && isMenuPath && !permission.read;

  // 조회 권한이 없는 화면이면 첫 허용 화면으로 보낸다 (screen-design.md 3장, D-027)
  useEffect(() => {
    if (blocked) router.replace(firstPath ?? "/");
  }, [blocked, firstPath, router]);

  const session = useMemo<SessionState | null>(
    () => (currentUser && myMenus ? { currentUser, myMenus, refresh } : null),
    [currentUser, myMenus, refresh],
  );

  if (!currentUser || !myMenus || !session) return null;

  async function handleLogout() {
    if (!confirmLeave()) return;
    try {
      await apiRequest("/api/auth/logout", { method: "POST", redirectOn401: false });
    } catch {
      // 로그아웃 요청이 실패해도 로그인 화면으로 보낸다
    }
    setCurrentUser(null);
    router.push("/login");
  }

  const tree = myMenus.menus;
  const currentMenuCd = tree.find((t) => t.items.some((d) => d.menuUrl === pathname))?.menuCd;
  const isOpen = (menuCd: string) => toggled[menuCd] ?? menuCd === currentMenuCd;

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link href="/" className={styles.systemName} onClickCapture={guardLink("/")}>
          기본 템플릿
        </Link>
        <div className={styles.userArea}>
          <span className={styles.userName}>
            {currentUser.userNm}
            {currentUser.grpNm ? `(${currentUser.grpNm})` : ""}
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
            {tree.map(({ menuCd, menuNm, items }) => {
              const open = isOpen(menuCd);
              return (
                <li key={menuCd}>
                  <button
                    type="button"
                    className={styles.menuGroup}
                    aria-expanded={open}
                    onClick={() => setToggled((prev) => ({ ...prev, [menuCd]: !open }))}
                  >
                    <span className={styles.menuArrow} aria-hidden="true">
                      {open ? "▼" : "▶"}
                    </span>
                    {menuNm}
                  </button>
                  {open && (
                    <ul className={styles.subMenu}>
                      {items.map((d) => (
                        <li key={`${d.menuCd}/${d.menuDtlCd}`}>
                          <Link
                            href={d.menuUrl}
                            className={pathname === d.menuUrl ? styles.menuLinkActive : styles.menuLink}
                            aria-current={pathname === d.menuUrl ? "page" : undefined}
                            onClickCapture={guardLink(d.menuUrl)}
                          >
                            {d.menuDtlNm}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
        <main className={styles.content}>
          {/* 비밀번호 변경 주기 안내 (R-029). 판단과 주기(SYS_CONFIG/PWD_CHG_CYCLE)는 서버가 준 값(GET /api/auth/me) */}
          {currentUser.pwdChangeDue && (
            <div className={styles.pwdNotice} role="note">
              비밀번호를 변경한 지 {currentUser.pwdChgCycle}개월이 지났습니다. 비밀번호를 변경해 주세요.{" "}
              <Link href="/account/password" onClickCapture={guardLink("/account/password")}>
                [비밀번호 변경]
              </Link>
            </div>
          )}
          <SessionContext.Provider value={session}>
            <UnsavedChangesContext.Provider value={setHasChanges}>
              {blocked ? null : children}
            </UnsavedChangesContext.Provider>
          </SessionContext.Provider>
        </main>
      </div>
    </div>
  );
}
