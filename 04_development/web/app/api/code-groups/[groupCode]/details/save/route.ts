import { readJsonObject, withUser } from "@/lib/server/http";
import { codeDetailSpec, saveCodeRows } from "@/lib/server/codeSave";

/** POST /api/code-groups/{groupCode}/details/save 상세코드 일괄 저장 */
export const POST = withUser(
  async (request, _user, ctx: RouteContext<"/api/code-groups/[groupCode]/details/save">) => {
    const { groupCode } = await ctx.params;
    return saveCodeRows(await readJsonObject(request), codeDetailSpec, {
      col: "group_code",
      value: groupCode,
    });
  },
);
