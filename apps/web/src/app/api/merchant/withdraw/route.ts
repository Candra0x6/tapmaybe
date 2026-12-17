import { merchantWithdrawRequestSchema } from "@tapmaybe/shared";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/http";
import { withdrawMerchantRevenueToL1 } from "@/server/solana-rail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const rawBody = await parseJsonBody(request, false);
    const body = merchantWithdrawRequestSchema.parse(rawBody);
    const result = await withdrawMerchantRevenueToL1({
      amountMicroUsdc: body.amountMicroUsdc,
      destinationWallet: body.destinationWallet,
    });
    return jsonOk(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
