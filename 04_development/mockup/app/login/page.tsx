"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import MockBanner from "@/components/MockBanner";
import TextField from "@/components/TextField";
import styles from "@/components/Form.module.css";
import { type LoginResult, useMockStore } from "@/lib/MockStore";
import { isBlank } from "@/lib/validation";

const LOGIN_FAILED = "아이디 또는 비밀번호가 올바르지 않습니다.";
const ACCOUNT_LOCKED = "로그인 실패 횟수를 초과하여 계정이 잠겼습니다. 관리자에게 문의하세요.";

/**
 * SCR-001 로그인. 아이디·비밀번호를 메모리의 가짜 사용자와 비교한다 (T-010).
 * 실패 횟수·잠금·성공 시 초기화는 MockStore.login 에서 설계서대로 처리하고,
 * 허용 횟수는 코드 관리의 SYS_CONFIG/LOGIN_FAIL_LIMIT 값을 쓴다.
 * 로그인 후에는 "/" 로 가서 조회 권한이 있는 첫 번째 화면으로 이동한다 (screen-design.md 2장).
 */
export default function LoginPage() {
  const router = useRouter();
  const { login } = useMockStore();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ loginId?: string; password?: string }>({});
  const [result, setResult] = useState<LoginResult | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (isBlank(loginId)) next.loginId = "아이디를 입력하세요.";
    if (isBlank(password)) next.password = "비밀번호를 입력하세요.";
    setErrors(next);
    setResult(null);
    if (Object.keys(next).length > 0) return;

    const r = login(loginId, password);
    if (r !== "ok") {
      setResult(r);
      return;
    }
    router.push("/");
  }

  return (
    <div className={styles.page}>
      <MockBanner />
      <main className={styles.center}>
        <div className={styles.card}>
          <p className={styles.systemName}>기본 템플릿</p>
          <h1 className={styles.title}>로그인</h1>
          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            {/* 목업에서만 표시 (T-006, T-010). 실제 구현에서는 표시하지 않는다. */}
            <div className={styles.formNote} role="note">
              목업 계정 (아이디 / 비밀번호). 회원가입한 계정은 가입할 때 입력한 비밀번호로
              들어갑니다.
              <ul className={styles.noteList}>
                <li>admin / admin1234 홍길동 (관리자 그룹)</li>
                <li>
                  kim01 / user1234 김철수 (기본 그룹): 비밀번호 변경일이 13개월 전이라 변경 안내가
                  나옵니다
                </li>
                <li>
                  lee01 / user1234 이영희 (기본 그룹): 잠긴 상태(실패 5회)라 로그인되지 않습니다
                </li>
                <li>park01 / user1234 박민수 (조회 그룹)</li>
              </ul>
            </div>
            {result && (
              <div className={styles.formError} role="alert">
                {result === "locked" ? ACCOUNT_LOCKED : LOGIN_FAILED}
              </div>
            )}
            <TextField
              id="loginId"
              label="아이디"
              value={loginId}
              onChange={setLoginId}
              error={errors.loginId}
              autoComplete="username"
            />
            <TextField
              id="password"
              label="비밀번호"
              type="password"
              value={password}
              onChange={setPassword}
              error={errors.password}
              autoComplete="current-password"
            />
            <button type="submit" className={styles.submit}>
              로그인
            </button>
          </form>
          <div className={styles.links}>
            <Link href="/signup">회원가입</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
