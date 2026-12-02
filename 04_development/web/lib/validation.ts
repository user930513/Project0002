/** 입력 폼 검증 도우미 (SCR-001 ~ SCR-003) */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmail(v: string): boolean {
  return EMAIL_RE.test(v.trim());
}

export function isBlank(v: string): boolean {
  return v.trim() === "";
}

export const PASSWORD_MIN_LENGTH = 8;
