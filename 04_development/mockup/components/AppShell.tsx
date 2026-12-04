"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import MockBanner from "./MockBanner";
import styles from "./AppShell.module.css";
import { useMockStore } from "@/lib/MockStore";
import { NON_MENU_PATHS, useMenuTree, useScreenPermission } from "@/lib/permission";
import { getPwdChgCycle, isPwdChangeDue } from "@/lib/sysConfig";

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

/**
 * 공통 레이아웃: 상단 헤더 + 좌측 메뉴 (screen-design.md 3장)
 * - 좌측 메뉴는 메모리 저장소의 menu_mst / menu_dtl 에서 조회 권한이 있는 것만 그린다
 * - 조회 권한이 없는 화면에 주소로 들어오면 조회 권한이 있는 첫 번째 화면으로 보낸다 (없으면 "/" 의 안내)
 */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, logout, groups, cdMst, cdDtl } = useMockStore();
  const { tree, firstPath } = useMenuTree();
  const permission = useScreenPermission();
  const isMenuPath = !NON_MENU_PATHS.includes(pathname);
  const blocked = !!currentUser && isMenuPath && !permission.read;
  /** 대메뉴를 눌러 펼침(true)·접음(false)을 바꾼 기록. 기록이 없으면 현재 화면이 속한 대메뉴만 펼친다 */
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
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

  // 로그인하지 않은 사용자는 /login 으로 보낸다
  useEffect(() => {
    if (!currentUser) router.replace("/login");
  }, [currentUser, router]);

  // 조회 권한이 없는 화면이면 첫 허용 화면으로 보낸다 (screen-design.md 3장, D-027)
  useEffect(() => {
    if (blocked) router.replace(firstPath ?? "/");
  }, [blocked, firstPath, router]);

  if (!currentUser) return null;

  function handleLogout() {
    if (!confirmLeave()) return;
    logout();
    router.push("/login");
  }

  const grpNm = groups.find((g) => g.grpCd === currentUser.grpCd)?.grpNm;
  // 비밀번호 변경 주기 안내 (R-029): 주기는 코드 관리의 SYS_CONFIG/PWD_CHG_CYCLE 값
  const pwdChgCycle = getPwdChgCycle(cdMst, cdDtl);
  const pwdChangeDue = isPwdChangeDue(currentUser, pwdChgCycle);
  const currentMenuCd = tree.find((t) => t.items.some((d) => d.menuUrl === pathname))?.mst.menuCd;
  const isOpen = (menuCd: string) => toggled[menuCd] ?? menuCd === currentMenuCd;

  return (
    <div className={styles.shell}>
      <MockBanner />
      <header className={styles.header}>
        <Link href="/" className={styles.systemName} onClickCapture={guardLink("/")}>
          기본 템플릿
        </Link>
        <div className={styles.userArea}>
          <span className={styles.userName}>
            {currentUser.userNm}
            {grpNm ? `(${grpNm})` : ""}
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
            {tree.map(({ mst, items }) => {
              const open = isOpen(mst.menuCd);
              return (
                <li key={mst.menuCd}>
                  <button
                    type="button"
                    className={styles.menuGroup}
                    aria-expanded={open}
                    onClick={() => setToggled((prev) => ({ ...prev, [mst.menuCd]: !open }))}
                  >
                    <span className={styles.menuArrow} aria-hidden="true">
                      {open ? "▼" : "▶"}
                    </span>
                    {mst.menuNm}
                  </button>
                  {open && (
                    <ul className={styles.subMenu}>
                      {items.map((d) => (
                        <li key={`${d.menuCd}/${d.menuDtlCd}`}>
                          <Link
                            href={d.menuUrl}
                            className={
                              pathname === d.menuUrl ? styles.menuLinkActive : styles.menuLink
                            }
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
          {pwdChangeDue && (
            <div className={styles.pwdNotice} role="note">
              비밀번호를 변경한 지 {pwdChgCycle}개월이 지났습니다. 비밀번호를 변경해 주세요.{" "}
              <Link href="/account/password" onClickCapture={guardLink("/account/password")}>
                [비밀번호 변경]
              </Link>
            </div>
          )}
          <UnsavedChangesContext.Provider value={setHasChanges}>
            {blocked ? null : children}
          </UnsavedChangesContext.Provider>
        </main>
      </div>
    </div>
  );
}
