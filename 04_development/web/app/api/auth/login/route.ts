import { NextResponse, type NextRequest } from "next/server";
import { getPool } from "@/lib/server/db";
import { BAD_REQUEST_MESSAGE, errorJson, readJsonObject, withErrors } from "@/lib/server/http";
import { getDummyHash, verifyPassword } from "@/lib/server/password";
import { SESSION_COOKIE, createSessionValue, sessionCookieOptions, type Role } from "@/lib/server/session";
import { isBlank, isEmail } from "@/lib/validation";

/** 이메일이 없는지 비밀번호가 틀렸는지 구분하지 않는다 (tech-design.md 3장, SCR-001) */
const LOGIN_FAILED = "이메일 또는 비밀번호가 올바르지 않습니다.";

/** POST /api/auth/login 로그인 */
export const POST = withErrors(async (request: NextRequest) => {
  const body = await readJsonObject(request);
  if (!body) return errorJson(400, BAD_REQUEST_MESSAGE);
  const email = typeof body.email === "string" ? body.email : "";
  const password = typeof body.password === "string" ? body.password : "";

  const errors: { field: string; message: string }[] = [];
  if (isBlank(email)) errors.push({ field: "email", message: "이메일을 입력하세요." });
  else if (!isEmail(email)) errors.push({ field: "email", message: "이메일 형식이 올바르지 않습니다." });
  if (isBlank(password)) errors.push({ field: "password", message: "비밀번호를 입력하세요." });
  if (errors.length > 0) return errorJson(400, "입력값을 확인하세요.", errors);

  const { rows } = await getPool().query<{
    id: string;
    email: string;
    name: string;
    role: Role;
    password_hash: string;
  }>("SELECT id, email, name, role, password_hash FROM users WHERE email = $1", [
    email.trim().toLowerCase(),
  ]);
  const user = rows[0];
  // 사용자가 없어도 해시 비교를 한 번 해서 응답 시간 차이를 줄인다
  const ok = await verifyPassword(password, user ? user.password_hash : await getDummyHash());
  if (!user || !ok) return errorJson(401, LOGIN_FAILED);

  const sessionUser = { id: Number(user.id), email: user.email, name: user.name, role: user.role };
  const res = NextResponse.json({ name: user.name, email: user.email, role: user.role });
  res.cookies.set(SESSION_COOKIE, createSessionValue(sessionUser), sessionCookieOptions);
  return res;
});
