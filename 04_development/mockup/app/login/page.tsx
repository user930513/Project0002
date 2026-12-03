"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import MockBanner from "@/components/MockBanner";
import TextField from "@/components/TextField";
import styles from "@/components/Form.module.css";
import { useMockStore } from "@/lib/MockStore";
import { isBlank, isEmail } from "@/lib/validation";

/**
 * SCR-001 로그인. 목업이므로 형식 검증만 하고(비밀번호는 비교하지 않음) 통과하면 로그인한다.
 * 회원가입한 계정의 이메일이면 그 계정으로, 그 밖의 이메일이면 관리자 홍길동으로 들어간다.
 */
export default function LoginPage() {
  const router = useRouter();
  const { login } = useMockStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [failed, setFailed] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (isBlank(email)) next.email = "이메일을 입력하세요.";
    else if (!isEmail(email)) next.email = "이메일 형식이 올바르지 않습니다.";
    if (isBlank(password)) next.password = "비밀번호를 입력하세요.";
    setErrors(next);
    setFailed(false);
    if (Object.keys(next).length > 0) return;

    if (!login(email)) {
      setFailed(true);
      return;
    }
    router.push("/codes");
  }

  return (
    <div className={styles.page}>
      <MockBanner />
      <main className={styles.center}>
        <div className={styles.card}>
          <p className={styles.systemName}>기본 템플릿</p>
          <h1 className={styles.title}>로그인</h1>
          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            {failed && (
              <div className={styles.formError} role="alert">
                이메일 또는 비밀번호가 올바르지 않습니다.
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
