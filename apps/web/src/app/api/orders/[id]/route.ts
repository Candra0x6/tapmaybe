import { orderIdParamSchema } from "@tapmaybe/shared";
import { handleRouteError, jsonOk } from "@/server/http";
import { getOrderWithLiveState } from "@/server/solana-rail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface OrderRouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: OrderRouteContext) {
  try {
    const { id } = await context.params;
    const orderId = orderIdParamSchema.parse(id);
    const result = await getOrderWithLiveState(orderId);
    return jsonOk(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
