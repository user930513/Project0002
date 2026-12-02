import { readJsonObject, withUser } from "@/lib/server/http";
import { commonCodeSpec, saveCodeRows } from "@/lib/server/codeSave";

/** POST /api/common-codes/save 공통코드 일괄 저장 { created, updated, deleted } */
export const POST = withUser(async (request) => saveCodeRows(await readJsonObject(request), commonCodeSpec));
