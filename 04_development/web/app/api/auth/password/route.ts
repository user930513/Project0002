import { getPool } from "@/lib/server/db";
import { BAD_REQUEST_MESSAGE, UNAUTHORIZED_MESSAGE, errorJson, readJsonObject, withUser } from "@/lib/server/http";
import { hashPassword, verifyPassword } from "@/lib/server/password";
import { PASSWORD_MIN_LENGTH } from "@/lib/validation";

/** POST /api/auth/password 비밀번호 변경. 현재 비밀번호를 확인한 뒤 바꾼다 (SCR-003) */
export const POST = withUser(async (request, user) => {
  const body = await readJsonObject(request);
  if (!body) return errorJson(400, BAD_REQUEST_MESSAGE);
  const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : "");
  const currentPassword = str("currentPassword");
  const newPassword = str("newPassword");
  const newPasswordConfirm = str("newPasswordConfirm");

  const errors: { field: string; message: string }[] = [];
  if (currentPassword === "")
    errors.push({ field: "currentPassword", message: "현재 비밀번호를 입력하세요." });
  if (newPassword === "") errors.push({ field: "newPassword", message: "새 비밀번호를 입력하세요." });
  else if (newPassword.length < PASSWORD_MIN_LENGTH)
    errors.push({ field: "newPassword", message: `새 비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상이어야 합니다.` });
  if (newPasswordConfirm === "")
    errors.push({ field: "newPasswordConfirm", message: "새 비밀번호 확인을 입력하세요." });
  else if (newPassword !== newPasswordConfirm)
    errors.push({
      field: "newPasswordConfirm",
      message: "새 비밀번호와 새 비밀번호 확인이 일치하지 않습니다.",
    });
  if (errors.length > 0) return errorJson(400, "입력값을 확인하세요.", errors);

  const { rows } = await getPool().query<{ password_hash: string }>(
    "SELECT password_hash FROM users WHERE id = $1",
    [user.id],
  );
  if (!rows[0]) return errorJson(401, UNAUTHORIZED_MESSAGE);
  if (!(await verifyPassword(currentPassword, rows[0].password_hash))) {
    return errorJson(400, "입력값을 확인하세요.", [
      { field: "currentPassword", message: "현재 비밀번호가 일치하지 않습니다." },
    ]);
  }

  await getPool().query("UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2", [
    await hashPassword(newPassword),
    user.id,
  ]);
  return Response.json({ message: "비밀번호를 변경했습니다." });
});
