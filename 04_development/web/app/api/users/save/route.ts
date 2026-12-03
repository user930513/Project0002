import { readJsonObject, withAdmin } from "@/lib/server/http";
import { saveUserRows } from "@/lib/server/userSave";

/**
 * POST /api/users/save 사용자 일괄 저장 { updated: [], deleted: [] } (관리자만, 추가 없음)
 * 본인 계정 삭제와 본인 권한 변경은 거절한다.
 */
export const POST = withAdmin(async (request, user) => saveUserRows(await readJsonObject(request), user));
