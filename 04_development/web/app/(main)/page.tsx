"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMenuTree } from "@/components/AppShell";
import styles from "@/components/PageTitle.module.css";

/**
 * 루트 경로: 조회 권한이 있는 첫 번째 화면으로 보낸다 (screen-design.md 2장).
 * 쓸 수 있는 화면이 하나도 없으면 빈 본문에 안내를 표시한다.
 * 로그인하지 않았으면 proxy.ts 와 공통 레이아웃이 /login 으로 보낸다.
 */
export default function Home() {
  const router = useRouter();
  const { firstPath } = useMenuTree();

  useEffect(() => {
    if (firstPath) router.replace(firstPath);
  }, [firstPath, router]);

  if (firstPath) return null;
  return <p className={styles.notice}>사용할 수 있는 화면이 없습니다. 관리자에게 문의하세요.</p>;
}
