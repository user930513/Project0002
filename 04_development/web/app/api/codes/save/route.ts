import { readJsonObject } from "@/lib/server/http";
import { withScreen } from "@/lib/server/permission";
import { cdMstSpec, saveCodeRows } from "@/lib/server/codeSave";

/** POST /api/codes/save 코드(cd_mst) 일괄 저장. 상세코드가 있는 코드는 삭제하지 않는다 */
export const POST = withScreen("POST /api/codes/save", async (request, user) =>
  saveCodeRows(await readJsonObject(request), cdMstSpec, user),
);
