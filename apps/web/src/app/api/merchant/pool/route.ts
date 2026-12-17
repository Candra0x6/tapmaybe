import { fundPoolRequestSchema } from "@tapmaybe/shared";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/http";
import { fundMerchantRewardPoolOnChain } from "@/server/solana-rail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const rawBody = await parseJsonBody(request, false);
    const body = fundPoolRequestSchema.parse(rawBody);
    const result = await fundMerchantRewardPoolOnChain(body.amountMicroUsdc);
    return jsonOk(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
