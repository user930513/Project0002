import { readJsonObject } from "@/lib/server/http";
import { saveCodeRows } from "@/lib/server/codeSave";
import { roleMstSpec } from "@/lib/server/authSave";
import { withScreen } from "@/lib/server/permission";

/**
 * POST /api/roles/save 롤(role_mst) 일괄 저장 { created, updated, deleted }
 * 삭제 제한(그룹이 쓰는 롤)과 본인 보호(본인 롤 삭제·레벨 변경·미사용)를 거절한다
 */
export const POST = withScreen("POST /api/roles/save", async (request, user) =>
  saveCodeRows(await readJsonObject(request), roleMstSpec, user),
);
