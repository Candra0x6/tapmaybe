import { createPaymentLinkRequestSchema } from "@tapmaybe/shared";
import { handleRouteError, jsonOk, parseJsonBody } from "@/server/http";
import { createPaymentLink, listPaymentLinks } from "@/server/merchant-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return jsonOk({ paymentLinks: listPaymentLinks() });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const rawBody = await parseJsonBody(request, false);
    const body = createPaymentLinkRequestSchema.parse(rawBody);
    const paymentLink = createPaymentLink(body);
    return jsonOk({ paymentLink }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
