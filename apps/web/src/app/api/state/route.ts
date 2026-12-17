import { stateQuerySchema } from "@tapmaybe/shared";
import { handleRouteError, jsonOk } from "@/server/http";
import { resolveSession } from "@/server/session";
import { getPosState } from "@/server/solana-rail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  let setCookieHeader: string | undefined;
  try {
    const url = new URL(request.url);
    const rawWallet = url.searchParams.get("wallet") ?? undefined;
    const query = stateQuerySchema.parse({ wallet: rawWallet });

    const resolved = resolveSession(request);
    setCookieHeader = resolved.setCookieHeader;

    const state = await getPosState(resolved.session, query.wallet);
    return jsonOk(state, { setCookieHeader });
  } catch (error) {
    return handleRouteError(error, setCookieHeader);
  }
}
