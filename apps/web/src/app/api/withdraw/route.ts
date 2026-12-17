import { customerWithdrawRequestSchema } from "@tapmaybe/shared";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/http";
import { resolveSession } from "@/server/session";
import { withdrawCustomerAssetToL1 } from "@/server/solana-rail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let setCookieHeader: string | undefined;
  try {
    const rawBody = await parseJsonBody(request, false);
    const body = customerWithdrawRequestSchema.parse(rawBody);

    const resolved = resolveSession(request);
    setCookieHeader = resolved.setCookieHeader;

    const result = await withdrawCustomerAssetToL1({
      session: resolved.session,
      asset: body.asset,
      amountRaw: body.amountRaw,
      destinationWallet: body.destinationWallet,
      signedTxBase64: body.signedTxBase64,
    });
    return jsonOk(result, { setCookieHeader });
  } catch (error) {
    return handleRouteError(error, setCookieHeader);
  }
}
