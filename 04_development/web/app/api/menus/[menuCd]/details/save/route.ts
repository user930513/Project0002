import { readJsonObject } from "@/lib/server/http";
import { saveCodeRows } from "@/lib/server/codeSave";
import { menuDtlSpec, menuScope } from "@/lib/server/authSave";
import { withScreen } from "@/lib/server/permission";

/**
 * POST /api/menus/{menuCd}/details/save 소메뉴(menu_dtl) 일괄 저장
 * 경로 검증(필수, "/" 시작, 전체 중복 불가)과 핵심 화면 보호(그룹 관리·메뉴 관리: 삭제·경로 변경·미사용 불가)
 */
export const POST = withScreen(
  "POST /api/menus/{menuCd}/details/save",
  async (request, user, ctx: RouteContext<"/api/menus/[menuCd]/details/save">) => {
    const { menuCd } = await ctx.params;
    return saveCodeRows(await readJsonObject(request), menuDtlSpec, user, menuScope(menuCd));
  },
);
