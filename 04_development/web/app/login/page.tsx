"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import TextField from "@/components/TextField";
import styles from "@/components/Form.module.css";
import { ApiError, apiRequest, fieldErrors } from "@/lib/api";
import { isBlank, isEmail } from "@/lib/validation";

/** SCR-001 로그인. POST /api/auth/login 으로 이메일·비밀번호를 확인한다. */
export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const next: typeof errors = {};
    if (isBlank(email)) next.email = "이메일을 입력하세요.";
    else if (!isEmail(email)) next.email = "이메일 형식이 올바르지 않습니다.";
    if (isBlank(password)) next.password = "비밀번호를 입력하세요.";
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      await apiRequest("/api/auth/login", {
        method: "POST",
        body: { email, password },
        redirectOn401: false,
      });
      // 화면 상태는 다른 화면에 다녀와도 남으므로(Next.js Activity) 로그아웃 뒤 비밀번호가 남지 않게 지운다
      setPassword("");
      router.push("/common-codes");
    } catch (err) {
      // 401: "이메일 또는 비밀번호가 올바르지 않습니다." (서버 문구)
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
              id="email"
              label="이메일"
              type="email"
              value={email}
              onChange={setEmail}
              error={errors.email}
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
