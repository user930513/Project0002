"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import MockBanner from "./MockBanner";
import styles from "./AppShell.module.css";
import { useMockStore } from "@/lib/MockStore";

const MENUS = [
  { href: "/common-codes", label: "공통코드 관리" },
  { href: "/code-groups", label: "코드그룹 관리" },
];

/** 공통 레이아웃: 상단 헤더 + 좌측 메뉴 (screen-design.md 3장) */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, logout } = useMockStore();

  // 로그인하지 않은 사용자는 /login 으로 보낸다
  useEffect(() => {
    if (!currentUser) router.replace("/login");
  }, [currentUser, router]);

  if (!currentUser) return null;

  function handleLogout() {
    logout();
    router.push("/login");
  }

  const roleLabel = currentUser.role === "ADMIN" ? "관리자" : "일반";

  return (
    <div className={styles.shell}>
      <MockBanner />
      <header className={styles.header}>
        <Link href="/common-codes" className={styles.systemName}>
          기본 템플릿
        </Link>
        <div className={styles.userArea}>
          <span className={styles.userName}>
            {currentUser.name}({roleLabel})
          </span>
          <Link href="/account/password" className={styles.headerButton}>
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
                >
                  {m.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <main className={styles.content}>{children}</main>
      </div>
    </div>
  );
}
