import { getPool } from "@/lib/server/db";
import { BAD_REQUEST_MESSAGE, UNAUTHORIZED_MESSAGE, errorJson, readJsonObject, withUser } from "@/lib/server/http";
import { hashPassword, verifyPassword } from "@/lib/server/password";
import { PASSWORD_MIN_LENGTH } from "@/lib/validation";

/**
 * POST /api/auth/password 비밀번호 변경. 현재 비밀번호를 확인한 뒤 바꾼다 (SCR-003).
 * 비밀번호 변경일시(pwd_chg_dt)를 지금으로 기록해 변경 주기 안내가 사라지게 한다 (R-029)
 */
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

  const { rows } = await getPool().query<{ pwd_hash: string }>(
    "SELECT pwd_hash FROM user_mst WHERE user_id = $1",
    [user.userId],
  );
  if (!rows[0]) return errorJson(401, UNAUTHORIZED_MESSAGE);
  if (!(await verifyPassword(currentPassword, rows[0].pwd_hash))) {
    return errorJson(400, "입력값을 확인하세요.", [
      { field: "currentPassword", message: "현재 비밀번호가 일치하지 않습니다." },
    ]);
  }

  await getPool().query("UPDATE user_mst SET pwd_hash = $1, pwd_chg_dt = now(), upd_dt = now() WHERE user_id = $2", [
    await hashPassword(newPassword),
    user.userId,
  ]);
  return Response.json({ message: "비밀번호를 변경했습니다." });
});
