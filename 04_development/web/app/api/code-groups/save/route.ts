import { readJsonObject, withUser } from "@/lib/server/http";
import { codeGroupSpec, saveCodeRows } from "@/lib/server/codeSave";

/** POST /api/code-groups/save 코드그룹 일괄 저장. 상세코드가 있는 그룹은 삭제하지 않는다 */
export const POST = withUser(async (request) => saveCodeRows(await readJsonObject(request), codeGroupSpec));
