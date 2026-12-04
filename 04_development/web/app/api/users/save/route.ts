import { readJsonObject } from "@/lib/server/http";
import { withScreen } from "@/lib/server/permission";
import { saveUserRows } from "@/lib/server/userSave";

/**
 * POST /api/users/save 사용자 일괄 저장 { updated: [], deleted: [] } (사용자 관리 저장 권한, 추가 없음)
 * 본인 계정 삭제와 본인 그룹 변경은 거절한다.
 */
export const POST = withScreen("POST /api/users/save", async (request, user) => saveUserRows(await readJsonObject(request), user));
