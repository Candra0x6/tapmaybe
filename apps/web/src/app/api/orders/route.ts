import {
  createOrderRequestSchema,
  type CreateOrderResponse,
} from "@tapmaybe/shared";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/http";
import {
  createOrder,
  getLatestPendingOrder,
  listRecentOrders,
} from "@/server/merchant-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const rawLimit = url.searchParams.get("limit");
    const parsedLimit = rawLimit ? Number.parseInt(rawLimit, 10) : 20;
    const limit =
      Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, 50)
        : 20;

    return jsonOk({
      orders: listRecentOrders(limit),
      activeOrder: getLatestPendingOrder(),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const rawBody = await parseJsonBody(request, false);
    const body = createOrderRequestSchema.parse(rawBody);
    const order = createOrder(body);
    const payload: CreateOrderResponse = { order };
    return jsonOk(payload, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
