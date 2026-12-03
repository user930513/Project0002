import { readJsonObject } from "@/lib/server/http";
import { saveGroupMenus } from "@/lib/server/groupMenuSave";
import { withScreen } from "@/lib/server/permission";

/** POST /api/groups/{grpCd}/menus/save 화면 권한 저장 { updated: [{ menuCd, menuDtlCd, readYn, saveYn }] } */
export const POST = withScreen(
  "POST /api/groups/{grpCd}/menus/save",
  async (request, user, ctx: RouteContext<"/api/groups/[grpCd]/menus/save">) => {
    const { grpCd } = await ctx.params;
    return saveGroupMenus(await readJsonObject(request), grpCd, user);
  },
);
