import { readJsonObject, withUser } from "@/lib/server/http";
import { cdDtlSpec, saveCodeRows } from "@/lib/server/codeSave";

/** POST /api/codes/{cd}/details/save 상세코드(cd_dtl) 일괄 저장 */
export const POST = withUser(async (request, _user, ctx: RouteContext<"/api/codes/[cd]/details/save">) => {
  const { cd } = await ctx.params;
  return saveCodeRows(await readJsonObject(request), cdDtlSpec, { col: "cd", value: cd });
});
