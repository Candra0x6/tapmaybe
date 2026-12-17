import { updatePaymentLinkRequestSchema } from "@tapmaybe/shared";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/http";
import { deletePaymentLink, updatePaymentLink } from "@/server/merchant-store";
import { getPaymentLinkWithLiveState } from "@/server/solana-rail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteParams) {
  try {
    const { id } = await context.params;
    const data = await getPaymentLinkWithLiveState(decodeURIComponent(id));
    return jsonOk(data);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request, context: RouteParams) {
  try {
    const { id } = await context.params;
    const rawBody = await parseJsonBody(request, false);
    const body = updatePaymentLinkRequestSchema.parse(rawBody);
    const paymentLink = updatePaymentLink(decodeURIComponent(id), body);
    return jsonOk({ paymentLink });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteParams) {
  try {
    const { id } = await context.params;
    const result = deletePaymentLink(decodeURIComponent(id));
    return jsonOk(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
