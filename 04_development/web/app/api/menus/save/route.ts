import { readJsonObject } from "@/lib/server/http";
import { saveCodeRows } from "@/lib/server/codeSave";
import { menuMstSpec } from "@/lib/server/authSave";
import { withScreen } from "@/lib/server/permission";

/**
 * POST /api/menus/save 대메뉴(menu_mst) 일괄 저장 { created, updated, deleted }
 * 소메뉴가 있는 대메뉴 삭제와, 핵심 화면 소메뉴가 속한 대메뉴의 미사용을 거절한다
 */
export const POST = withScreen("POST /api/menus/save", async (request, user) =>
  saveCodeRows(await readJsonObject(request), menuMstSpec, user),
);
