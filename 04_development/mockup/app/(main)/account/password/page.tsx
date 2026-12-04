"use client";

import { useState } from "react";
import PageTitle from "@/components/PageTitle";
import TextField from "@/components/TextField";
import styles from "@/components/Form.module.css";
import { useMockStore } from "@/lib/MockStore";
import { PASSWORD_MIN_LENGTH } from "@/lib/validation";

type Errors = { currentPassword?: string; newPassword?: string; newPasswordConfirm?: string };

/** SCR-003 비밀번호 변경. 가짜 사용자의 비밀번호(메모리)와 비교한다. */
export default function PasswordPage() {
  const { changePassword, currentUser } = useMockStore();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setDone(false);
    const next: Errors = {};
    if (currentPassword === "") next.currentPassword = "현재 비밀번호를 입력하세요.";
    if (newPassword === "") next.newPassword = "새 비밀번호를 입력하세요.";
    else if (newPassword.length < PASSWORD_MIN_LENGTH)
      next.newPassword = `새 비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상이어야 합니다.`;
    if (newPasswordConfirm === "") next.newPasswordConfirm = "새 비밀번호 확인을 입력하세요.";
    else if (newPassword !== newPasswordConfirm)
      next.newPasswordConfirm = "새 비밀번호와 새 비밀번호 확인이 일치하지 않습니다.";

    if (Object.keys(next).length === 0 && !changePassword(currentPassword, newPassword)) {
      next.currentPassword = "현재 비밀번호가 일치하지 않습니다.";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setCurrentPassword("");
    setNewPassword("");
    setNewPasswordConfirm("");
    setDone(true);
  }

  return (
    <>
      <PageTitle>비밀번호 변경</PageTitle>
      <div className={styles.panel}>
        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          {/* 목업에서만 표시 (D-013, D-029: 로그인한 사용자의 목업 비밀번호). 실제 구현에서는 표시하지 않는다. */}
          <div className={styles.formNote} role="note">
            목업 현재 비밀번호: {currentUser?.pwd}
          </div>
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
