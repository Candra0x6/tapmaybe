import { topUpRequestSchema } from "@tapmaybe/shared";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/http";
import { resolveSession } from "@/server/session";
import { executeTopUp } from "@/server/solana-rail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let setCookieHeader: string | undefined;
  try {
    const rawBody = await parseJsonBody(request, true);
    const body = topUpRequestSchema.parse(rawBody);

    const resolved = resolveSession(request);
    setCookieHeader = resolved.setCookieHeader;

    const result = await executeTopUp(resolved.session, body.walletAddress);
    return jsonOk(result, { setCookieHeader });
  } catch (error) {
    return handleRouteError(error, setCookieHeader);
  }
}
