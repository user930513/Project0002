"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import MockBanner from "@/components/MockBanner";
import TextField from "@/components/TextField";
import styles from "@/components/Form.module.css";
import { useMockStore } from "@/lib/MockStore";
import { LOGIN_ID_HINT, PASSWORD_MIN_LENGTH, isBlank, isEmail, isLoginId } from "@/lib/validation";

type Errors = {
  loginId?: string;
  name?: string;
  email?: string;
  password?: string;
  passwordConfirm?: string;
};

/**
 * SCR-002 회원가입. 가입한 사용자는 기본 그룹(DEFAULT)으로 메모리에만 추가된다 (R-024).
 * 아이디는 필수·규칙·중복, 이메일은 선택(입력하면 형식·중복, 대소문자 무시)을 검사한다 (D-032).
 */
export default function SignupPage() {
  const router = useRouter();
  const { signup } = useMockStore();
  const [loginId, setLoginId] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next: Errors = {};
    if (isBlank(loginId)) next.loginId = "아이디를 입력하세요.";
    else if (!isLoginId(loginId)) next.loginId = "아이디 형식이 올바르지 않습니다.";
    if (isBlank(name)) next.name = "이름을 입력하세요.";
    if (!isBlank(email) && !isEmail(email)) next.email = "이메일 형식이 올바르지 않습니다.";
    if (password === "") next.password = "비밀번호를 입력하세요.";
    else if (password.length < PASSWORD_MIN_LENGTH)
      next.password = `비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상이어야 합니다.`;
    if (passwordConfirm === "") next.passwordConfirm = "비밀번호 확인을 입력하세요.";
    else if (password !== passwordConfirm)
      next.passwordConfirm = "비밀번호와 비밀번호 확인이 일치하지 않습니다.";

    if (Object.keys(next).length === 0) {
      const r = signup({ loginId, name, email, password });
      if (r.dupLoginId) next.loginId = "이미 사용 중인 아이디입니다.";
      if (r.dupEmail) next.email = "이미 가입된 이메일입니다.";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    router.push("/login");
  }

  return (
    <div className={styles.page}>
      <MockBanner />
      <main className={styles.center}>
        <div className={styles.card}>
          <p className={styles.systemName}>기본 템플릿</p>
          <h1 className={styles.title}>회원가입</h1>
          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            <TextField
              id="loginId"
              label="아이디"
              value={loginId}
              onChange={setLoginId}
              error={errors.loginId}
              hint={LOGIN_ID_HINT}
              autoComplete="username"
            />
            <TextField id="name" label="이름" value={name} onChange={setName} error={errors.name} />
            <TextField
              id="email"
              label="이메일 (선택)"
              type="email"
              value={email}
              onChange={setEmail}
              error={errors.email}
              autoComplete="email"
            />
            <TextField
              id="password"
              label="비밀번호"
              type="password"
              value={password}
              onChange={setPassword}
              error={errors.password}
              autoComplete="new-password"
            />
            <TextField
              id="passwordConfirm"
              label="비밀번호 확인"
              type="password"
              value={passwordConfirm}
              onChange={setPasswordConfirm}
              error={errors.passwordConfirm}
              autoComplete="new-password"
            />
            <button type="submit" className={styles.submit}>
              가입하기
            </button>
          </form>
          <div className={styles.links}>
            <Link href="/login">로그인으로 돌아가기</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
