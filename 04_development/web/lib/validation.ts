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

/** 앞뒤 공백만 없애고 검사한다. 대문자는 소문자로 바꾸지 않고 형식 오류로 본다 (D-034) */
export function isLoginId(v: string): boolean {
  return LOGIN_ID_RE.test(v.trim());
}

/** 회원가입 아이디 입력란 아래 안내 문구 (SCR-002) */
export const LOGIN_ID_HINT = "영문 소문자로 시작, 영문 소문자·숫자 4~20자";

/** user_mst.email varchar(255) */
export const EMAIL_MAX_LENGTH = 255;

// ---------- 로그인 (SCR-001) 문구: 화면과 서버가 같이 쓴다 ----------
/** 아이디가 없는지 비밀번호가 틀렸는지 구분하지 않는다 */
export const LOGIN_FAILED_MESSAGE = "아이디 또는 비밀번호가 올바르지 않습니다.";
/** 잠긴 계정 (잠기는 순간의 실패에도 이 문구, R-028) */
export const ACCOUNT_LOCKED_MESSAGE = "로그인 실패 횟수를 초과하여 계정이 잠겼습니다. 관리자에게 문의하세요.";
