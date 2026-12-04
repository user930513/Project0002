import { errorJson } from "@/lib/server/http";
import { GRP_NOT_FOUND_MESSAGE, loadGroupMenus } from "@/lib/server/groupMenuSave";
import { withScreen } from "@/lib/server/permission";

/** GET /api/groups/{grpCd}/menus 그룹의 화면 권한 (대·소메뉴 모두 "사용"인 모든 소메뉴 + 조회·저장) */
export const GET = withScreen(
  "GET /api/groups/{grpCd}/menus",
  async (_request, _user, ctx: RouteContext<"/api/groups/[grpCd]/menus">) => {
    const { grpCd } = await ctx.params;
    const items = await loadGroupMenus(grpCd);
    if (!items) return errorJson(404, GRP_NOT_FOUND_MESSAGE);
    return Response.json({ items });
  },
);
