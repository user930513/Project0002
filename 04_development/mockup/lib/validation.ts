/** 입력 폼 검증 도우미 (SCR-001 ~ SCR-003) */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmail(v: string): boolean {
  return EMAIL_RE.test(v.trim());
}

export function isBlank(v: string): boolean {
  return v.trim() === "";
}

export const PASSWORD_MIN_LENGTH = 8;

/** 로그인 아이디 규칙: 영문 소문자로 시작하는 영문 소문자+숫자 4~20자 (SCR-002, data-model.md user_mst.login_id) */
const LOGIN_ID_RE = /^[a-z][a-z0-9]{3,19}$/;

export function isLoginId(v: string): boolean {
  return LOGIN_ID_RE.test(v.trim());
}

/** 회원가입 아이디 입력란 아래 안내 문구 (SCR-002) */
export const LOGIN_ID_HINT = "영문 소문자로 시작, 영문 소문자·숫자 4~20자";
