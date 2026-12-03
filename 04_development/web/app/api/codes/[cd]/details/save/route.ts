import { readJsonObject } from "@/lib/server/http";
import { cdDtlSpec, cdScope, saveCodeRows } from "@/lib/server/codeSave";
import { withScreen } from "@/lib/server/permission";

/** POST /api/codes/{cd}/details/save 상세코드(cd_dtl) 일괄 저장 */
export const POST = withScreen(
  "POST /api/codes/{cd}/details/save",
  async (request, user, ctx: RouteContext<"/api/codes/[cd]/details/save">) => {
    const { cd } = await ctx.params;
    return saveCodeRows(await readJsonObject(request), cdDtlSpec, user, cdScope(cd));
  },
);
