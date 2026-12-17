import { updateMerchantConfigRequestSchema } from "@tapmaybe/shared";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/http";
import { updateMerchantConfigAndEconomics } from "@/server/solana-rail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const rawBody = await parseJsonBody(request, false);
    const body = updateMerchantConfigRequestSchema.parse(rawBody);
    const result = await updateMerchantConfigAndEconomics(body);
    return jsonOk(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
