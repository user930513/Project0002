import { readJsonObject } from "@/lib/server/http";
import { saveCodeRows } from "@/lib/server/codeSave";
import { userGrpSpec } from "@/lib/server/authSave";
import { withScreen } from "@/lib/server/permission";

/**
 * POST /api/groups/save 그룹(user_grp) 일괄 저장 { created, updated, deleted }
 * 삭제 제한(본인 그룹, DEFAULT, 소속 사용자가 있는 그룹)과 본인 보호(롤 변경·미사용)를 거절한다
 */
export const POST = withScreen("POST /api/groups/save", async (request, user) =>
  saveCodeRows(await readJsonObject(request), userGrpSpec, user),
);
