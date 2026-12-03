import type { NextRequest } from "next/server";
import { getPool } from "@/lib/server/db";
import { BAD_REQUEST_MESSAGE, errorJson, readJsonObject, withErrors } from "@/lib/server/http";
import { hashPassword } from "@/lib/server/password";
import { DEFAULT_GRP_CD } from "@/lib/permissionRules";
import { PASSWORD_MIN_LENGTH, isBlank, isEmail } from "@/lib/validation";

const EMAIL_MAX_LENGTH = 255; // user_mst.email varchar(255)
const NAME_MAX_LENGTH = 100; // user_mst.user_nm varchar(100)

/** POST /api/auth/signup 회원가입. 기본 그룹 DEFAULT 에 넣는다 (tech-design.md 3장, SCR-002, R-024) */
export const POST = withErrors(async (request: NextRequest) => {
  const body = await readJsonObject(request);
  if (!body) return errorJson(400, BAD_REQUEST_MESSAGE);
  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : "");
  const name = str("name");
  const email = str("email");
  const password = str("password");
  const passwordConfirm = str("passwordConfirm");

  // 화면(SCR-002)과 같은 검증
  const errors: { field: string; message: string }[] = [];
  if (isBlank(name)) errors.push({ field: "name", message: "이름을 입력하세요." });
  else if (name.trim().length > NAME_MAX_LENGTH)
    errors.push({ field: "name", message: `이름은 최대 ${NAME_MAX_LENGTH}자입니다.` });
  if (isBlank(email)) errors.push({ field: "email", message: "이메일을 입력하세요." });
  else if (!isEmail(email)) errors.push({ field: "email", message: "이메일 형식이 올바르지 않습니다." });
  else if (email.trim().length > EMAIL_MAX_LENGTH)
    errors.push({ field: "email", message: `이메일은 최대 ${EMAIL_MAX_LENGTH}자입니다.` });
  if (password === "") errors.push({ field: "password", message: "비밀번호를 입력하세요." });
  else if (password.length < PASSWORD_MIN_LENGTH)
    errors.push({ field: "password", message: `비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상이어야 합니다.` });
  if (passwordConfirm === "")
    errors.push({ field: "passwordConfirm", message: "비밀번호 확인을 입력하세요." });
  else if (password !== passwordConfirm)
    errors.push({ field: "passwordConfirm", message: "비밀번호와 비밀번호 확인이 일치하지 않습니다." });
  if (errors.length > 0) return errorJson(400, "입력값을 확인하세요.", errors);

  const passwordHash = await hashPassword(password);
  const { rowCount } = await getPool().query(
    `INSERT INTO user_mst (email, pwd_hash, user_nm, grp_cd) VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING`,
    [email.trim().toLowerCase(), passwordHash, name.trim(), DEFAULT_GRP_CD],
  );
  if (rowCount === 0)
    return errorJson(409, "이미 가입된 이메일입니다.", [{ field: "email", message: "이미 가입된 이메일입니다." }]);
  return Response.json({ message: "가입했습니다." }, { status: 201 });
});
