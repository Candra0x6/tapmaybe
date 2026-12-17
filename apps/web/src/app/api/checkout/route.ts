import { checkoutRequestSchema } from "@tapmaybe/shared";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/http";
import { resolveSession } from "@/server/session";
import { executeCheckout } from "@/server/solana-rail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let setCookieHeader: string | undefined;
  try {
    const rawBody = await parseJsonBody(request, false);
    const body = checkoutRequestSchema.parse(rawBody);

    const resolved = resolveSession(request);
    setCookieHeader = resolved.setCookieHeader;

    const result = await executeCheckout({
      session: resolved.session,
      itemSlug: body.itemSlug,
      orderId: body.orderId,
      paymentLinkCode: body.paymentLinkCode,
      quantity: body.quantity,
      customerNote: body.customerNote,
      customAmountMicroUsdc: body.customAmountMicroUsdc,
      customLabel: body.customLabel,
      idempotencyKey: body.idempotencyKey,
    });
    return jsonOk(result, { setCookieHeader });
  } catch (error) {
    return handleRouteError(error, setCookieHeader);
  }
}
