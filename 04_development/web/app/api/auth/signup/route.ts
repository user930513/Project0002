import type { NextRequest } from "next/server";
import { getPool } from "@/lib/server/db";
import { BAD_REQUEST_MESSAGE, errorJson, readJsonObject, withErrors } from "@/lib/server/http";
import { hashPassword } from "@/lib/server/password";
import { DEFAULT_GRP_CD } from "@/lib/permissionRules";
import { EMAIL_MAX_LENGTH, PASSWORD_MIN_LENGTH, isBlank, isEmail, isLoginId } from "@/lib/validation";

const NAME_MAX_LENGTH = 100; // user_mst.user_nm varchar(100)
const DUP_LOGIN_ID = "이미 사용 중인 아이디입니다.";
const DUP_EMAIL = "이미 가입된 이메일입니다.";

type FieldError = { field: string; message: string };

/** 아이디 중복, 이메일 중복(대소문자 무시) */
async function duplicateErrors(loginId: string, email: string | null): Promise<FieldError[]> {
  const { rows } = await getPool().query<{ dup_id: boolean; dup_email: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM user_mst WHERE login_id = $1) AS dup_id,
            ($2::text IS NOT NULL AND EXISTS (SELECT 1 FROM user_mst WHERE lower(email) = lower($2))) AS dup_email`,
    [loginId, email],
  );
  const errors: FieldError[] = [];
  if (rows[0].dup_id) errors.push({ field: "loginId", message: DUP_LOGIN_ID });
  if (rows[0].dup_email) errors.push({ field: "email", message: DUP_EMAIL });
  return errors;
}

/**
 * POST /api/auth/signup 회원가입 { loginId, name, email, password, passwordConfirm }.
 * 기본 그룹 DEFAULT 에 넣는다 (tech-design.md 3장, SCR-002, R-024).
 * - 아이디: 필수, 영문 소문자로 시작하는 영문 소문자+숫자 4~20자, 중복 불가. 앞뒤 공백만 없애고 대문자는 형식 오류 (D-034)
 * - 이메일: 선택. 입력하면 형식, 중복 불가(대소문자 무시, D-031). 소문자로 저장한다
 * - 비밀번호 변경일시(pwd_chg_dt)는 가입 시각 (R-029)
 */
export const POST = withErrors(async (request: NextRequest) => {
  const body = await readJsonObject(request);
  if (!body) return errorJson(400, BAD_REQUEST_MESSAGE);
  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : "");
  const loginId = str("loginId");
  const name = str("name");
  const email = str("email");
  const password = str("password");
  const passwordConfirm = str("passwordConfirm");

  // 화면(SCR-002)과 같은 검증
  const errors: FieldError[] = [];
  if (isBlank(loginId)) errors.push({ field: "loginId", message: "아이디를 입력하세요." });
  else if (!isLoginId(loginId)) errors.push({ field: "loginId", message: "아이디 형식이 올바르지 않습니다." });
  if (isBlank(name)) errors.push({ field: "name", message: "이름을 입력하세요." });
  else if (name.trim().length > NAME_MAX_LENGTH)
    errors.push({ field: "name", message: `이름은 최대 ${NAME_MAX_LENGTH}자입니다.` });
  if (!isBlank(email)) {
    if (!isEmail(email)) errors.push({ field: "email", message: "이메일 형식이 올바르지 않습니다." });
    else if (email.trim().length > EMAIL_MAX_LENGTH)
      errors.push({ field: "email", message: `이메일은 최대 ${EMAIL_MAX_LENGTH}자입니다.` });
  }
  if (password === "") errors.push({ field: "password", message: "비밀번호를 입력하세요." });
  else if (password.length < PASSWORD_MIN_LENGTH)
    errors.push({ field: "password", message: `비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상이어야 합니다.` });
  if (passwordConfirm === "")
    errors.push({ field: "passwordConfirm", message: "비밀번호 확인을 입력하세요." });
  else if (password !== passwordConfirm)
    errors.push({ field: "passwordConfirm", message: "비밀번호와 비밀번호 확인이 일치하지 않습니다." });
  if (errors.length > 0) return errorJson(400, "입력값을 확인하세요.", errors);

  const id = loginId.trim();
  const mail = isBlank(email) ? null : email.trim().toLowerCase();
  const dup = await duplicateErrors(id, mail);
  if (dup.length > 0) return errorJson(409, dup[0].message, dup);

  const passwordHash = await hashPassword(password);
  // 검사 뒤 같은 아이디·이메일이 먼저 가입된 경우(동시 요청)는 UNIQUE 제약에 걸려 넣지 않는다
  const { rowCount } = await getPool().query(
    `INSERT INTO user_mst (login_id, email, pwd_hash, user_nm, grp_cd, pwd_chg_dt)
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT DO NOTHING`,
    [id, mail, passwordHash, name.trim(), DEFAULT_GRP_CD],
  );
  if (rowCount === 0) {
    const again = await duplicateErrors(id, mail);
    return errorJson(409, again[0]?.message ?? DUP_LOGIN_ID, again);
  }
  return Response.json({ message: "가입했습니다." }, { status: 201 });
});
