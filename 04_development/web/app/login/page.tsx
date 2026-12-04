"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import TextField from "@/components/TextField";
import styles from "@/components/Form.module.css";
import { ApiError, apiRequest, fieldErrors } from "@/lib/api";
import { isBlank } from "@/lib/validation";

/**
 * SCR-001 로그인. POST /api/auth/login 으로 아이디·비밀번호를 확인한다.
 * 실패 횟수·잠금·성공 시 초기화는 서버가 하고, 실패 문구("아이디 또는 비밀번호가 올바르지 않습니다." /
 * 잠금 문구)는 서버가 돌려준 것을 그대로 보여준다 (R-028).
 */
export default function LoginPage() {
  const router = useRouter();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ loginId?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const next: typeof errors = {};
    if (isBlank(loginId)) next.loginId = "아이디를 입력하세요.";
    if (isBlank(password)) next.password = "비밀번호를 입력하세요.";
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      await apiRequest("/api/auth/login", {
        method: "POST",
        body: { loginId, password },
        redirectOn401: false,
      });
      setPassword("");
      // 로그인하면 "/" 를 거쳐 조회 권한이 있는 첫 번째 화면으로 간다 (screen-design.md 2장)
      router.push("/");
    } catch (err) {
      // 401: "아이디 또는 비밀번호가 올바르지 않습니다." 또는 잠금 문구 (서버 문구)
      const fe = fieldErrors(err);
      if (Object.keys(fe).length > 0) setErrors(fe);
      else setFormError(err instanceof ApiError ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={styles.page}>
      <main className={styles.center}>
        <div className={styles.card}>
          <p className={styles.systemName}>기본 템플릿</p>
          <h1 className={styles.title}>로그인</h1>
          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            {formError && (
              <div className={styles.formError} role="alert">
                {formError}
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
