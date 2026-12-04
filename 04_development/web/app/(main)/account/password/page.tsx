"use client";

import { useState } from "react";
import { useRefreshSession } from "@/components/AppShell";
import PageTitle from "@/components/PageTitle";
import TextField from "@/components/TextField";
import styles from "@/components/Form.module.css";
import { ApiError, apiRequest, fieldErrors } from "@/lib/api";
import { PASSWORD_MIN_LENGTH } from "@/lib/validation";

type Errors = { currentPassword?: string; newPassword?: string; newPasswordConfirm?: string };

/**
 * SCR-003 비밀번호 변경. POST /api/auth/password 에서 현재 비밀번호를 확인한 뒤 바꾼다.
 * 바꾸면 비밀번호 변경일시가 지금으로 기록되므로, 현재 사용자를 다시 읽어 변경 주기 안내를 없앤다 (R-029)
 */
export default function PasswordPage() {
  const refreshSession = useRefreshSession();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setDone(false);
    const next: Errors = {};
    if (currentPassword === "") next.currentPassword = "현재 비밀번호를 입력하세요.";
    if (newPassword === "") next.newPassword = "새 비밀번호를 입력하세요.";
    else if (newPassword.length < PASSWORD_MIN_LENGTH)
      next.newPassword = `새 비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상이어야 합니다.`;
    if (newPasswordConfirm === "") next.newPasswordConfirm = "새 비밀번호 확인을 입력하세요.";
    else if (newPassword !== newPasswordConfirm)
      next.newPasswordConfirm = "새 비밀번호와 새 비밀번호 확인이 일치하지 않습니다.";

    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      await apiRequest("/api/auth/password", {
        method: "POST",
        body: { currentPassword, newPassword, newPasswordConfirm },
      });
    } catch (err) {
      // 현재 비밀번호 불일치("현재 비밀번호가 일치하지 않습니다.") 등은 해당 입력칸 아래에 표시
      const fe = fieldErrors(err);
      if (Object.keys(fe).length > 0) setErrors(fe);
      else if (!(err instanceof ApiError && err.status === 401))
        setFormError(err instanceof ApiError ? err.message : String(err));
      return;
    } finally {
      setSubmitting(false);
    }

    setCurrentPassword("");
    setNewPassword("");
    setNewPasswordConfirm("");
    setDone(true);
    void refreshSession();
  }

  return (
    <>
      <PageTitle>비밀번호 변경</PageTitle>
      <div className={styles.panel}>
        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          {formError && (
            <div className={styles.formError} role="alert">
              {formError}
            </div>
          )}
          {done && <div className={styles.formSuccess}>비밀번호를 변경했습니다.</div>}
          <TextField
            id="currentPassword"
            label="현재 비밀번호"
            type="password"
            value={currentPassword}
            onChange={setCurrentPassword}
            error={errors.currentPassword}
            autoComplete="current-password"
          />
          <TextField
            id="newPassword"
            label="새 비밀번호"
            type="password"
            value={newPassword}
            onChange={setNewPassword}
            error={errors.newPassword}
            autoComplete="new-password"
          />
          <TextField
            id="newPasswordConfirm"
            label="새 비밀번호 확인"
            type="password"
            value={newPasswordConfirm}
            onChange={setNewPasswordConfirm}
            error={errors.newPasswordConfirm}
            autoComplete="new-password"
          />
          <button type="submit" className={styles.submit}>
            변경
          </button>
        </form>
      </div>
    </>
  );
}
